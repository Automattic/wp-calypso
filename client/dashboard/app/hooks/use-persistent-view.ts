import { userPreferenceQuery, userPreferenceOptimisticMutation } from '@automattic/api-queries';
import { useSuspenseQuery, useMutation } from '@tanstack/react-query';
import { useNavigate, useMatches } from '@tanstack/react-router';
import fastDeepEqual from 'fast-deep-equal/es6';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { setTransientQueryParamsAtPathname } from '../transient-query-params';
import type { AnyRouteMatch } from '@tanstack/react-router';
import type { Filter, Operator, SortDirection, View } from '@wordpress/dataviews';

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
	 * Also syncs the sort to the URL query params, as `sort` (the field) and
	 * `order` (`asc` or `desc`), so a sorted list can be bookmarked or shared.
	 * The sort is still persisted to Calypso preferences; a sort in the URL wins.
	 * The route's `validateSearch` must keep both params; see `validateSortQueryParams`.
	 */
	syncSortToQueryParams?: boolean;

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
	syncSortToQueryParams = false,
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

	const sortField: unknown = syncSortToQueryParams ? queryParams?.sort : undefined;
	const sortDirection: unknown = queryParams?.order;
	const urlSort = useMemo( () => {
		if ( typeof sortField !== 'string' || sortField === '' ) {
			return undefined;
		}
		return { field: sortField, direction: sortDirection === 'desc' ? 'desc' : 'asc' } as const;
	}, [ sortField, sortDirection ] );
	const sort = urlSort ?? baseView.sort;

	const transientProperties: TransientProperties = useMemo(
		() => ( { page, search, ...( syncSortToQueryParams && { sort } ) } ),
		[ page, search, sort, syncSortToQueryParams ]
	);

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

	useEffect( () => {
		setTransientFilters(
			transientQueryParamFilterFields.map( ( filterField ) =>
				getTransientFilter(
					filterField,
					queryParams[ getFilterFieldName( filterField ) ],
					lockQueryParamFilters
				)
			)
		);

		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [ JSON.stringify( transientQueryParamFilterFields ), lockQueryParamFilters ] );

	useEffect( () => {
		if ( ! matches || matches.length === 0 ) {
			return;
		}

		let transientQueryParams: Record< string, unknown > = {};
		transientFilters.forEach( ( { field } ) => {
			transientQueryParams[ field ] = queryParams[ field ];
		} );
		transientQueryParams = mergeQueryParamsWithTransientProperties( transientQueryParams, {
			...transientProperties,
			...( syncSortToQueryParams && { sort: urlSort } ),
		} );
		setTransientQueryParamsAtPathname(
			matches[ matches.length - 1 ].pathname.replace( /\/$/, '' ),
			transientQueryParams
		);
	}, [
		matches,
		transientProperties,
		transientFilters,
		queryParams,
		syncSortToQueryParams,
		urlSort,
	] );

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
			const newTransientFilterFields = transientQueryParamFilterFields
				.filter( ( filterField ) => {
					const field = getFilterFieldName( filterField );
					return newView.filters?.some(
						( filter ) =>
							filter.field === field &&
							fastDeepEqual(
								filter.value,
								getTransientFilter( filterField, queryParams[ field ], lockQueryParamFilters ).value
							)
					);
				} )
				.map( getFilterFieldName );

			if ( queryParams ) {
				const newTransientProperties: TransientProperties = {
					page: newView.page,
					search: newView.search,
					...( syncSortToQueryParams && { sort: newView.sort } ),
				};

				if ( ! fastDeepEqual( newTransientFilterFields, transientFilterFields ) ) {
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
			lockQueryParamFilters,
			syncSortToQueryParams,
			navigate,
			baseView,
			defaultView,
			persistView,
		]
	);

	const isViewModified = !! persistedView || !! urlSort;

	const resetView = useCallback( () => {
		persistView( undefined );
		navigate( {
			search: mergeQueryParamsWithTransientProperties( queryParams, {
				page: 1,
				search: '',
				...( syncSortToQueryParams && { sort: undefined } ),
			} ),
			replace: true,
		} );
	}, [ persistView, navigate, queryParams, syncSortToQueryParams ] );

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

/**
 * Keeps the `sort` and `order` query params for a route whose list passes
 * `syncSortToQueryParams` to `usePersistentView`. Spread it into the route's
 * `validateSearch` result.
 */
export function validateSortQueryParams( search: Record< string, unknown > ): {
	sort?: string;
	order?: SortDirection;
} {
	return {
		sort: typeof search.sort === 'string' && search.sort !== '' ? search.sort : undefined,
		order: search.order === 'asc' || search.order === 'desc' ? search.order : undefined,
	};
}

interface TransientProperties {
	page?: number;
	search?: string;
	// Only present when the sort is synced to the URL.
	sort?: View[ 'sort' ];
}

function mergeQueryParamsWithTransientProperties(
	queryParams: any,
	transientProperties: TransientProperties
): any {
	const { page, search } = transientProperties;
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

	if ( 'sort' in transientProperties ) {
		const { sort } = transientProperties;
		if ( sort?.field ) {
			newQueryParams.sort = sort.field;
			newQueryParams.order = sort.direction;
		} else {
			delete newQueryParams.sort;
			delete newQueryParams.order;
		}
	}

	return newQueryParams;
}
