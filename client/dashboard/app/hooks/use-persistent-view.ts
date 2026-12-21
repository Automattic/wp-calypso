import { userPreferenceQuery, userPreferenceOptimisticMutation } from '@automattic/api-queries';
import { useSuspenseQuery, useMutation } from '@tanstack/react-query';
import { useNavigate, useMatches } from '@tanstack/react-router';
import fastDeepEqual from 'fast-deep-equal/es6';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { setTransientQueryParamsAtPathname } from '../transient-query-params';
import type { AnyRouteMatch } from '@tanstack/react-router';
import type { Filter, Operator, View } from '@wordpress/dataviews';

/**
 * A field to build a transient filter for, optionally with the operator its
 * DataViews field declares.
 *
 * Operators taking a tuple or an object rather than a value are excluded: a
 * query param carries a single string.
 */
export type QueryParamFilterField =
	string | { field: string; operator: Exclude< Operator, 'between' | 'inThePast' | 'over' > };

function getFilterFieldName( filterField: QueryParamFilterField ): string {
	return typeof filterField === 'string' ? filterField : filterField.field;
}

export interface UseViewOptions {
	/**
	 * Unique slug to identify the view.
	 * Used as the suffix for the Calypso preference name.
	 */
	slug: string;

	/**
	 * Default view to use if no persisted view exists yet.
	 */
	defaultView: View;

	/**
	 * The URL query params in the current page.
	 * If passed, transient properties (`page` and `search`) are synced to the URL query params.
	 */
	queryParams?: any;

	/**
	 * Fields that should become transient filters when present in the URL query params.
	 * The returned view's `filters` will be merged with the transient filters.
	 *
	 * Pair a field with an operator where its DataViews field declares something
	 * other than the `isAny` default. The operator decides whether the filter
	 * holds a list or a bare value, and DataViews reads it with the selection
	 * model the field declares, so a mismatch leaves the filter chip empty.
	 */
	queryParamFilterFields?: QueryParamFilterField[];

	/**
	 * Marks the transient filters as locked, so that the DataViews reset control
	 * leaves them in place. Use it where the filter is imposed by the surrounding
	 * page rather than chosen by the user.
	 */
	lockQueryParamFilters?: boolean;

	/**
	 * Also writes changes to the `queryParamFilterFields` filters back to the URL
	 * query params, so a filtered list can be bookmarked or shared. A query param
	 * holds a single value, so a filter on several values is persisted to Calypso
	 * preferences instead, and its query param is removed.
	 */
	syncQueryParamFilters?: boolean;

	/**
	 * Sanitize the field by removing any invalid or malformed entries and migrating deprecated fields.
	 */
	sanitizeFields?: ( fields: View[ 'fields' ] ) => View[ 'fields' ];
}

/**
 * Hook for managing DataViews view state.
 * Transient properties (`page` and `search`) are synced to the URL query params,
 * while the rest of the properties is persisted to Calypso preferences.
 */
export function usePersistentView( options: UseViewOptions ) {
	const navigate = useNavigate();
	const matches = useMatches();

	return useBasePersistentView( {
		...options,
		navigate,
		matches,
	} );
}

export function useBasePersistentView( {
	slug,
	defaultView,
	queryParams,
	queryParamFilterFields = [],
	lockQueryParamFilters = false,
	syncQueryParamFilters = false,
	matches,
	sanitizeFields,
	navigate,
}: UseViewOptions & {
	matches?: AnyRouteMatch[];
	navigate: ( {
		search,
		replace,
	}: {
		search: any;
		replace?: boolean;
		resetScroll?: boolean;
	} ) => void;
} ): {
	view: View;
	updateView: ( newView: View ) => void;
	resetView?: () => void;
} {
	const preferenceName = `hosting-dashboard-dataviews-view-${ slug }` as const;

	const { data: persistedView } = useSuspenseQuery( userPreferenceQuery( preferenceName ) );
	const { mutate: persistView } = useMutation( userPreferenceOptimisticMutation( preferenceName ) );

	// A persisted view only stores `fields` when they differ from the default's,
	// so screens that adjust the default's fields (e.g. by width) keep doing so.
	const baseView = useMemo( () => {
		if ( ! persistedView ) {
			return defaultView;
		}
		return withDefaultColumnStyles(
			'fields' in persistedView ? persistedView : { ...persistedView, fields: defaultView.fields },
			defaultView
		);
	}, [ persistedView, defaultView ] );

	const page = parseInt( queryParams?.page ) || baseView.page || 1;
	const search = queryParams?.search || baseView.search || '';

	const transientProperties = useMemo( () => ( { page, search } ), [ page, search ] );

	const transientQueryParamFilterFields = queryParamFilterFields.filter(
		( filterField ) => queryParams && queryParams[ getFilterFieldName( filterField ) ] !== undefined
	);

	const transientFilterFields = transientQueryParamFilterFields.map( getFilterFieldName );

	const [ transientFilters, setTransientFilters ] = useState< Filter[] >( () =>
		transientQueryParamFilterFields.map( ( filterField ) =>
			getTransientFilter(
				filterField,
				queryParams[ getFilterFieldName( filterField ) ],
				lockQueryParamFilters
			)
		)
	);

	// Changes when a filter's query param is added, removed or changes value.
	const transientQueryParamFiltersKey = JSON.stringify( [
		lockQueryParamFilters,
		transientQueryParamFilterFields.map( ( filterField ) => [
			filterField,
			queryParams[ getFilterFieldName( filterField ) ],
		] ),
	] );

	// Updated while rendering rather than in an effect, so the list never renders
	// the new `page` from the URL with the old filters, e.g. after going Back.
	const [ syncedTransientQueryParamFiltersKey, setSyncedTransientQueryParamFiltersKey ] = useState(
		transientQueryParamFiltersKey
	);
	if ( syncedTransientQueryParamFiltersKey !== transientQueryParamFiltersKey ) {
		setSyncedTransientQueryParamFiltersKey( transientQueryParamFiltersKey );
		setTransientFilters(
			transientQueryParamFilterFields.map( ( filterField ) =>
				getTransientFilter(
					filterField,
					queryParams[ getFilterFieldName( filterField ) ],
					lockQueryParamFilters
				)
			)
		);
	}

	useEffect( () => {
		if ( ! matches || matches.length === 0 ) {
			return;
		}

		let transientQueryParams: Record< string, unknown > = {};
		transientFilters.forEach( ( { field } ) => {
			transientQueryParams[ field ] = queryParams[ field ];
		} );
		transientQueryParams = mergeQueryParamsWithTransientProperties(
			transientQueryParams,
			transientProperties
		);
		setTransientQueryParamsAtPathname(
			matches[ matches.length - 1 ].pathname.replace( /\/$/, '' ),
			transientQueryParams
		);
	}, [ matches, transientProperties, transientFilters, queryParams ] );

	// Merge transient properties and filters from query params into the view.
	const view: View = useMemo( () => {
		const mergedView = {
			...baseView,
			...transientProperties,
			...( transientFilters.length > 0 && {
				filters: [
					...( baseView.filters || [] ).filter(
						( filter ) => ! transientFilterFields.includes( filter.field )
					),
					...transientFilters,
				],
			} ),
		};

		if ( sanitizeFields ) {
			mergedView.fields = sanitizeFields( mergedView.fields );
		}

		return mergedView;
	}, [ baseView, transientProperties, transientFilterFields, transientFilters, sanitizeFields ] );

	const updateView = useCallback(
		( newView: View ) => {
			const filterQueryParams =
				syncQueryParamFilters && queryParams
					? getQueryParamsFromFilters( queryParamFilterFields, newView.filters )
					: undefined;

			const newTransientFilterFields = filterQueryParams
				? Object.keys( filterQueryParams ).filter(
						( field ) => filterQueryParams[ field ] !== undefined
					)
				: transientQueryParamFilterFields
						.filter( ( filterField ) => {
							const field = getFilterFieldName( filterField );
							return newView.filters?.some(
								( filter ) =>
									filter.field === field &&
									fastDeepEqual(
										filter.value,
										getTransientFilter( filterField, queryParams[ field ], lockQueryParamFilters )
											.value
									)
							);
						} )
						.map( getFilterFieldName );

			if ( queryParams ) {
				const newTransientProperties = {
					page: newView.page,
					search: newView.search,
				};

				if ( filterQueryParams && haveFilterQueryParamsChanged( queryParams, filterQueryParams ) ) {
					setTransientFilters(
						( newView.filters || [] ).filter( ( filter ) =>
							newTransientFilterFields.includes( filter.field )
						)
					);
					navigate( {
						search: mergeQueryParamsWithTransientProperties(
							mergeFilterQueryParams( queryParams, filterQueryParams ),
							newTransientProperties
						),
						replace: true,
					} );
				} else if ( ! fastDeepEqual( newTransientFilterFields, transientFilterFields ) ) {
					setTransientFilters( [] );
					navigate( {
						search: mergeQueryParamsWithTransientProperties(
							clearQueryParamsFromTransientFilters( queryParams, transientFilterFields ),
							newTransientProperties
						),
						replace: true,
					} );
				} else if ( ! fastDeepEqual( newTransientProperties, transientProperties ) ) {
					navigate( {
						search: mergeQueryParamsWithTransientProperties( queryParams, newTransientProperties ),
						resetScroll: false,
					} );
				}
			}

			let viewToPersist = newView;
			viewToPersist = removeTransientPropertiesFromView( viewToPersist );
			viewToPersist = removeTransientFiltersFromView( viewToPersist, newTransientFilterFields );
			viewToPersist = keepPersistedFiltersOverriddenByQueryParams(
				viewToPersist,
				baseView,
				newTransientFilterFields.filter(
					( field ) =>
						! filterQueryParams ||
						! haveFilterQueryParamsChanged( queryParams, {
							[ field ]: filterQueryParams[ field ],
						} )
				)
			);
			viewToPersist = removeEmptyFiltersFromView( viewToPersist );

			// Persist view if different from baseView.
			if ( ! fastDeepEqual( viewToPersist, baseView ) ) {
				if ( fastDeepEqual( viewToPersist, defaultView ) ) {
					persistView( undefined );
				} else {
					persistView( removeDefaultFieldsFromView( viewToPersist, defaultView ) );
				}
			}
		},
		[
			queryParams,
			transientProperties,
			transientFilterFields,
			transientQueryParamFilterFields,
			queryParamFilterFields,
			lockQueryParamFilters,
			syncQueryParamFilters,
			navigate,
			baseView,
			defaultView,
			persistView,
		]
	);

	// Filters the visitor chose, rather than ones the surrounding page imposes.
	const hasSyncedQueryParamFilters = syncQueryParamFilters && ! lockQueryParamFilters;
	const isViewModified =
		!! persistedView || ( hasSyncedQueryParamFilters && transientFilters.length > 0 );

	const resetView = useCallback( () => {
		persistView( undefined );
		navigate( {
			search: mergeQueryParamsWithTransientProperties(
				hasSyncedQueryParamFilters
					? clearQueryParamsFromTransientFilters( queryParams, transientFilterFields )
					: queryParams,
				{ page: 1, search: '' }
			),
			replace: true,
		} );
	}, [ persistView, navigate, queryParams, hasSyncedQueryParamFilters, transientFilterFields ] );

	return { view, updateView, resetView: isViewModified ? resetView : undefined };
}

// DataViews holds a list for these and a bare value for the rest.
const MULTI_SELECTION_OPERATORS: Operator[] = [ 'isAny', 'isNone', 'isAll', 'isNotAll' ];

function getTransientFilter(
	filterField: QueryParamFilterField,
	rawValue: unknown,
	isLocked = false
): Filter {
	const field = getFilterFieldName( filterField );
	const operator = typeof filterField === 'string' ? 'isAny' : filterField.operator;
	const stringValue = String( rawValue );
	const lock = isLocked ? { isLocked: true } : {};
	if ( stringValue === 'true' || stringValue === 'false' ) {
		return { field, operator: 'is', value: stringValue === 'true', ...lock } as Filter;
	}
	const value = MULTI_SELECTION_OPERATORS.includes( operator ) ? [ stringValue ] : stringValue;
	return { field, operator, value, ...lock } as Filter;
}

/**
 * The query param value for each field's filter, or `undefined` where the
 * filter is missing or doesn't fit a single query param.
 */
function getQueryParamsFromFilters(
	filterFields: QueryParamFilterField[],
	filters: Filter[] = []
): Record< string, string | number | boolean | undefined > {
	return Object.fromEntries(
		filterFields.map( ( filterField ) => {
			const field = getFilterFieldName( filterField );
			const filter = filters.find( ( { field: filterFieldName } ) => filterFieldName === field );
			return [ field, filter && getQueryParamFromFilter( filterField, filter ) ];
		} )
	);
}

function getQueryParamFromFilter(
	filterField: QueryParamFilterField,
	{ operator, value }: Filter
): string | number | boolean | undefined {
	// `getTransientFilter` reads `true` and `false` as an `is` filter.
	if ( operator === 'is' && typeof value === 'boolean' ) {
		return value;
	}
	const expectedOperator = typeof filterField === 'string' ? 'isAny' : filterField.operator;
	if ( operator !== expectedOperator ) {
		return undefined;
	}
	let singleValue: unknown = value;
	if ( MULTI_SELECTION_OPERATORS.includes( operator ) ) {
		singleValue = Array.isArray( value ) && value.length === 1 ? value[ 0 ] : undefined;
	}
	if ( typeof singleValue === 'number' ) {
		return singleValue;
	}
	if ( typeof singleValue !== 'string' || singleValue === '' ) {
		return undefined;
	}
	// The router quotes a string that reads as a number, e.g. `?site=%22123%22`,
	// which a route validating it as a number would drop.
	return String( Number( singleValue ) ) === singleValue ? Number( singleValue ) : singleValue;
}

function haveFilterQueryParamsChanged(
	queryParams: Record< string, unknown >,
	filterQueryParams: Record< string, unknown >
): boolean {
	return Object.entries( filterQueryParams ).some(
		( [ field, value ] ) =>
			( value === undefined ? undefined : String( value ) ) !==
			( queryParams[ field ] === undefined ? undefined : String( queryParams[ field ] ) )
	);
}

function mergeFilterQueryParams(
	queryParams: Record< string, unknown >,
	filterQueryParams: Record< string, unknown >
) {
	const newQueryParams = { ...queryParams };

	Object.entries( filterQueryParams ).forEach( ( [ field, value ] ) => {
		if ( value === undefined ) {
			delete newQueryParams[ field ];
		} else {
			newQueryParams[ field ] = value;
		}
	} );

	return newQueryParams;
}

function removeTransientPropertiesFromView( view: View ): View {
	const viewToPersist = { ...view };

	delete viewToPersist.page;
	delete viewToPersist.startPosition;
	delete viewToPersist.search;

	return viewToPersist;
}

function removeTransientFiltersFromView( view: View, transientFilterFields: string[] ): View {
	return {
		...view,
		filters: view.filters?.filter( ( filter ) => ! transientFilterFields.includes( filter.field ) ),
	};
}

/**
 * Keeps the persisted filters on fields whose filter, read from the URL query
 * params, the visitor left unchanged, so opening a link to a filtered list
 * doesn't replace the filter they saved.
 */
function keepPersistedFiltersOverriddenByQueryParams(
	view: View,
	persistedView: View,
	unchangedTransientFilterFields: string[]
): View {
	const persistedFilters = ( persistedView.filters || [] ).filter( ( { field } ) =>
		unchangedTransientFilterFields.includes( field )
	);
	if ( persistedFilters.length === 0 ) {
		return view;
	}
	return { ...view, filters: [ ...persistedFilters, ...( view.filters || [] ) ] };
}

function removeEmptyFiltersFromView( view: View ): View {
	if ( ( view.filters || [] ).length === 0 ) {
		delete view.filters;
	}
	return view;
}

// Users can't change column widths, so they follow the default view's: a persisted
// copy would keep the widths of the release it was saved in.
function withDefaultColumnStyles( view: View, defaultView: View ): View {
	if ( view.type !== 'table' || defaultView.type !== 'table' || ! defaultView.layout?.styles ) {
		return view;
	}
	return { ...view, layout: { ...view.layout, styles: defaultView.layout.styles } };
}

function removeDefaultFieldsFromView( view: View, defaultView: View ): View {
	if ( ! fastDeepEqual( view.fields, defaultView.fields ) ) {
		return view;
	}
	const viewToPersist = { ...view };
	delete viewToPersist.fields;
	return viewToPersist;
}

function clearQueryParamsFromTransientFilters( queryParams: any, transientFilterFields: string[] ) {
	const newQueryParams = { ...queryParams };

	transientFilterFields.forEach( ( field ) => {
		delete newQueryParams[ field ];
	} );

	return newQueryParams;
}

function mergeQueryParamsWithTransientProperties(
	queryParams: any,
	{ page, search }: { page?: number; search?: string }
): any {
	const newQueryParams = { ...queryParams };

	if ( page === 1 ) {
		delete newQueryParams.page;
	} else {
		newQueryParams.page = page;
	}

	if ( search === '' ) {
		delete newQueryParams.search;
	} else {
		newQueryParams.search = search;
	}

	return newQueryParams;
}
