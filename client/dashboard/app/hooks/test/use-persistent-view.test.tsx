/**
 * @vitest-environment jsdom
 */

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createRouter, RouterProvider, createRootRoute, createRoute } from '@tanstack/react-router';
import { act, renderHook, waitFor } from '@testing-library/react';
import nock from 'nock';
import { createContext, Suspense, useContext, useLayoutEffect } from 'react';
import { usePersistentView } from '../use-persistent-view';
import type { QueryParamFilterField } from '../use-persistent-view';
import type { View } from '@wordpress/dataviews';

const defaultView: View = {
	type: 'table',
	layout: { density: 'compact' },
	sort: { field: 'name', direction: 'asc' },
};
const slug = 'sites';

function createTestWrapper() {
	const queryClient = new QueryClient( { defaultOptions: { queries: { retry: false } } } );
	const ChildrenContext = createContext< React.ReactNode >( null );
	const rootRoute = createRootRoute();
	const RouteChildren = () => (
		<Suspense fallback={ null }>{ useContext( ChildrenContext ) }</Suspense>
	);
	const indexRoute = createRoute( {
		getParentRoute: () => rootRoute,
		path: '/',
		component: RouteChildren,
	} );
	const router = createRouter( {
		routeTree: rootRoute.addChildren( [ indexRoute ] ),
	} );

	const Wrapper = ( { children }: { children: React.ReactNode } ) => (
		<QueryClientProvider client={ queryClient }>
			<ChildrenContext.Provider value={ children }>
				<RouterProvider router={ router } />
			</ChildrenContext.Provider>
		</QueryClientProvider>
	);

	return { Wrapper, getRouter: () => router };
}

function mockGetCalypsoPreferences( preferences: any ) {
	return nock( 'https://public-api.wordpress.com' )
		.get( '/rest/v1.1/me/preferences' )
		.reply( 200, { calypso_preferences: preferences } );
}

function mockUpdateCalypsoPreferences( preferences?: any ) {
	return nock( 'https://public-api.wordpress.com' )
		.post(
			'/rest/v1.1/me/preferences',
			preferences && {
				calypso_preferences: preferences,
			}
		)
		.reply( 200 );
}

describe( 'usePersistentView', () => {
	describe( 'view', () => {
		test( 'should return the default view if there is no persisted view yet', async () => {
			mockGetCalypsoPreferences( {} );

			const { Wrapper } = createTestWrapper();
			const { result } = renderHook( () => usePersistentView( { slug, defaultView } ), {
				wrapper: Wrapper,
			} );

			await waitFor( () => {
				expect( result.current.view ).toEqual( {
					...defaultView,
					page: 1,
					search: '',
				} );
			} );
		} );

		test( 'should return the persisted view if exists', async () => {
			const persistedView = {
				type: 'grid',
				layout: { previewSize: 120 },
				sort: { field: 'name', direction: 'asc' },
			};
			mockGetCalypsoPreferences( {
				'hosting-dashboard-dataviews-view-sites': persistedView,
			} );

			const { Wrapper } = createTestWrapper();
			const { result } = renderHook( () => usePersistentView( { slug, defaultView } ), {
				wrapper: Wrapper,
			} );

			await waitFor( () => {
				expect( result.current.view ).toEqual( {
					...persistedView,
					page: 1,
					search: '',
				} );
			} );
		} );

		test( 'should return the persisted view with synced transient properties from the current URL query params', async () => {
			const persistedView = {
				type: 'grid',
				layout: { previewSize: 120 },
				sort: { field: 'name', direction: 'asc' },
			};
			mockGetCalypsoPreferences( {
				'hosting-dashboard-dataviews-view-sites': persistedView,
			} );

			const { Wrapper } = createTestWrapper();

			const queryParams = { 'current-param': 'current-value', page: 2, search: 'test' };
			const { result } = renderHook(
				() => usePersistentView( { slug, defaultView, queryParams } ),
				{
					wrapper: Wrapper,
				}
			);

			await waitFor( () => {
				expect( result.current.view ).toEqual( {
					...persistedView,
					page: 2,
					search: 'test',
				} );
			} );
		} );

		test( 'should return the persisted view merged with transient filters from the current URL query params', async () => {
			const persistedView = {
				type: 'grid',
				layout: { previewSize: 120 },
				sort: { field: 'status', direction: 'asc' },
				filters: [ { field: 'status', operator: 'isAny', value: [ 'active' ] } ],
			};
			mockGetCalypsoPreferences( {
				'hosting-dashboard-dataviews-view-sites': persistedView,
			} );

			const { Wrapper } = createTestWrapper();

			const queryParams = {
				'current-param': 'current-value',
				page: 2,
				search: 'test',
				domainName: 'example.com',
			};
			const queryParamFilterFields = [ 'domainName' ];
			const { result } = renderHook(
				() =>
					usePersistentView( {
						slug,
						defaultView,
						queryParams,
						queryParamFilterFields,
					} ),
				{
					wrapper: Wrapper,
				}
			);

			await waitFor( () => {
				expect( result.current.view ).toEqual( {
					...persistedView,
					filters: [
						{ field: 'status', operator: 'isAny', value: [ 'active' ] },
						{ field: 'domainName', operator: 'isAny', value: [ 'example.com' ] },
					],
					page: 2,
					search: 'test',
				} );
			} );
		} );

		test( 'should lock the transient filters when `lockQueryParamFilters` is set', async () => {
			mockGetCalypsoPreferences( {} );

			const { Wrapper } = createTestWrapper();

			const queryParams = { domainName: 'example.com' };
			const queryParamFilterFields = [ 'domainName' ];
			const { result } = renderHook(
				() =>
					usePersistentView( {
						slug,
						defaultView,
						queryParams,
						queryParamFilterFields,
						lockQueryParamFilters: true,
					} ),
				{ wrapper: Wrapper }
			);

			await waitFor( () => {
				expect( result.current.view.filters ).toEqual( [
					{ field: 'domainName', operator: 'isAny', value: [ 'example.com' ], isLocked: true },
				] );
			} );
		} );

		test( 'should build a bare-value filter for a field whose operator is single-selection', async () => {
			mockGetCalypsoPreferences( {} );

			const { Wrapper } = createTestWrapper();

			const queryParams = { status: 'unassigned' };
			const queryParamFilterFields: QueryParamFilterField[] = [
				{ field: 'status', operator: 'is' },
			];
			const { result } = renderHook(
				() =>
					usePersistentView( {
						slug,
						defaultView,
						queryParams,
						queryParamFilterFields,
					} ),
				{ wrapper: Wrapper }
			);

			await waitFor( () => {
				expect( result.current.view.filters ).toEqual( [
					{ field: 'status', operator: 'is', value: 'unassigned' },
				] );
			} );
		} );

		test( 'should convert "true"/"false" query param values into a boolean `is` filter', async () => {
			mockGetCalypsoPreferences( {} );

			const { Wrapper } = createTestWrapper();

			const queryParams = { is_deleted: 'true' };
			const queryParamFilterFields = [ 'is_deleted' ];
			const { result } = renderHook(
				() =>
					usePersistentView( {
						slug,
						defaultView,
						queryParams,
						queryParamFilterFields,
					} ),
				{ wrapper: Wrapper }
			);

			await waitFor( () => {
				expect( result.current.view.filters ).toEqual( [
					{ field: 'is_deleted', operator: 'is', value: true },
				] );
			} );
		} );

		test( 'should follow the default view fields when the persisted view has none', async () => {
			const persistedView = {
				type: 'table',
				sort: { field: 'name', direction: 'desc' },
			};
			mockGetCalypsoPreferences( {
				'hosting-dashboard-dataviews-view-sites': persistedView,
			} );

			const { Wrapper } = createTestWrapper();
			const { result, rerender } = renderHook(
				( { fields }: { fields: string[] } ) =>
					usePersistentView( { slug, defaultView: { ...defaultView, fields } } ),
				{ wrapper: Wrapper, initialProps: { fields: [ 'status' ] } }
			);

			await waitFor( () => {
				expect( result.current.view ).toEqual( {
					...persistedView,
					fields: [ 'status' ],
					page: 1,
					search: '',
				} );
			} );

			rerender( { fields: [ 'status', 'payment-method' ] } );

			await waitFor( () => {
				expect( result.current.view.fields ).toEqual( [ 'status', 'payment-method' ] );
			} );
		} );

		test( 'should keep the persisted view fields over the default view fields', async () => {
			const persistedView = {
				type: 'table',
				sort: { field: 'name', direction: 'asc' },
				fields: [ 'status' ],
			};
			mockGetCalypsoPreferences( {
				'hosting-dashboard-dataviews-view-sites': persistedView,
			} );

			const { Wrapper } = createTestWrapper();
			const { result } = renderHook(
				() =>
					usePersistentView( {
						slug,
						defaultView: { ...defaultView, fields: [ 'status', 'payment-method' ] },
					} ),
				{ wrapper: Wrapper }
			);

			await waitFor( () => {
				expect( result.current.view.fields ).toEqual( [ 'status' ] );
			} );
		} );
	} );

	describe( 'updateView', () => {
		test( 'should persist the new view', async () => {
			mockGetCalypsoPreferences( {} );

			const viewToPersist: View = {
				type: 'grid',
				layout: { previewSize: 120 },
				sort: { field: 'name', direction: 'asc' },
			};
			const expectedUpdatePreferences = mockUpdateCalypsoPreferences( {
				'hosting-dashboard-dataviews-view-sites': viewToPersist,
			} );

			const { Wrapper } = createTestWrapper();
			const { result } = renderHook( () => usePersistentView( { slug, defaultView } ), {
				wrapper: Wrapper,
			} );

			await waitFor( () => {
				expect( result.current.updateView ).toBeTruthy();
			} );

			act( () => {
				result.current.updateView( {
					...viewToPersist,
					page: 1,
					search: '',
				} );
			} );

			await waitFor( () => {
				expect( expectedUpdatePreferences.isDone() ).toBe( true );
			} );
		} );

		test( 'should not persist fields that match the default view', async () => {
			mockGetCalypsoPreferences( {} );

			const viewToPersist: View = {
				type: 'table',
				layout: { density: 'compact' },
				sort: { field: 'name', direction: 'desc' },
			};
			const expectedUpdatePreferences = mockUpdateCalypsoPreferences( {
				'hosting-dashboard-dataviews-view-sites': viewToPersist,
			} );

			const { Wrapper } = createTestWrapper();
			const { result } = renderHook(
				() => usePersistentView( { slug, defaultView: { ...defaultView, fields: [ 'status' ] } } ),
				{ wrapper: Wrapper }
			);

			await waitFor( () => {
				expect( result.current.updateView ).toBeTruthy();
			} );

			act( () => {
				result.current.updateView( {
					...viewToPersist,
					fields: [ 'status' ],
					page: 1,
					search: '',
				} );
			} );

			await waitFor( () => {
				expect( expectedUpdatePreferences.isDone() ).toBe( true );
			} );
		} );

		test( 'should persist fields that differ from the default view', async () => {
			mockGetCalypsoPreferences( {} );

			const viewToPersist: View = {
				type: 'table',
				layout: { density: 'compact' },
				sort: { field: 'name', direction: 'asc' },
				fields: [ 'status', 'payment-method' ],
			};
			const expectedUpdatePreferences = mockUpdateCalypsoPreferences( {
				'hosting-dashboard-dataviews-view-sites': viewToPersist,
			} );

			const { Wrapper } = createTestWrapper();
			const { result } = renderHook(
				() => usePersistentView( { slug, defaultView: { ...defaultView, fields: [ 'status' ] } } ),
				{ wrapper: Wrapper }
			);

			await waitFor( () => {
				expect( result.current.updateView ).toBeTruthy();
			} );

			act( () => {
				result.current.updateView( { ...viewToPersist, page: 1, search: '' } );
			} );

			await waitFor( () => {
				expect( expectedUpdatePreferences.isDone() ).toBe( true );
			} );
		} );

		test( 'should sync transient properties to the current URL query params without persisting the view', async () => {
			mockGetCalypsoPreferences( {} );
			mockUpdateCalypsoPreferences();

			const { Wrapper, getRouter } = createTestWrapper();

			const queryParams = { 'current-param': 'current-value' };
			const { result } = renderHook(
				() => usePersistentView( { slug, defaultView, queryParams } ),
				{
					wrapper: Wrapper,
				}
			);

			await waitFor( () => {
				expect( result.current.updateView ).toBeTruthy();
			} );

			act( () => {
				result.current.updateView( {
					type: 'grid',
					layout: { previewSize: 120 },
					sort: { field: 'name', direction: 'asc' },
					page: 2,
					startPosition: undefined,
					search: 'test',
				} );
			} );

			await waitFor( () => {
				const router = getRouter();
				expect( router?.state.location.search ).toEqual( {
					'current-param': 'current-value',
					page: 2,
					search: 'test',
				} );
			} );

			expect( result.current.resetView ).toBeFalsy();
		} );

		test( 'should remove transient filters from the current URL query params if no longer in the view', async () => {
			mockGetCalypsoPreferences( {} );
			mockUpdateCalypsoPreferences();

			const { Wrapper, getRouter } = createTestWrapper();

			const queryParams = { 'current-param': 'current-value', domainName: 'active' };
			const queryParamFilterFields = [ 'domainName' ];
			const { result } = renderHook(
				() => usePersistentView( { slug, defaultView, queryParams, queryParamFilterFields } ),
				{
					wrapper: Wrapper,
				}
			);

			await waitFor( () => {
				expect( result.current.updateView ).toBeTruthy();
			} );

			act( () => {
				result.current.updateView( {
					...defaultView,
					filters: [ { field: 'status', operator: 'isAny', value: [ 'active' ] } ],
				} );
			} );

			await waitFor( () => {
				const router = getRouter();
				expect( router?.state.location.search ).toEqual( {
					'current-param': 'current-value',
				} );
			} );
		} );

		test( 'should remove a bare-value transient filter from the current URL query params if no longer in the view', async () => {
			mockGetCalypsoPreferences( {} );
			mockUpdateCalypsoPreferences();

			const { Wrapper, getRouter } = createTestWrapper();

			const queryParams = { 'current-param': 'current-value', status: 'unassigned' };
			const queryParamFilterFields: QueryParamFilterField[] = [
				{ field: 'status', operator: 'is' },
			];
			const { result } = renderHook(
				() => usePersistentView( { slug, defaultView, queryParams, queryParamFilterFields } ),
				{
					wrapper: Wrapper,
				}
			);

			await waitFor( () => {
				expect( result.current.updateView ).toBeTruthy();
			} );

			act( () => {
				result.current.updateView( {
					...defaultView,
					filters: [ { field: 'status', operator: 'is', value: 'assigned' } ],
				} );
			} );

			await waitFor( () => {
				const router = getRouter();
				expect( router?.state.location.search ).toEqual( {
					'current-param': 'current-value',
				} );
			} );
		} );
		test( 'should reset the page in the current URL query params when a transient filter is removed', async () => {
			mockGetCalypsoPreferences( {} );
			mockUpdateCalypsoPreferences();

			const { Wrapper, getRouter } = createTestWrapper();

			const queryParams = { status: 'unassigned', page: 3 };
			const queryParamFilterFields = [ 'status' ];
			const { result } = renderHook(
				() => usePersistentView( { slug, defaultView, queryParams, queryParamFilterFields } ),
				{
					wrapper: Wrapper,
				}
			);

			await waitFor( () => {
				expect( result.current.updateView ).toBeTruthy();
			} );

			act( () => {
				result.current.updateView( { ...result.current.view, filters: [], page: 1 } );
			} );

			await waitFor( () => {
				const router = getRouter();
				expect( router?.state.location.search ).toEqual( {} );
			} );
		} );
	} );

	describe( 'resetView', () => {
		test( 'should clear the persisted view', async () => {
			const persistedView = {
				type: 'grid',
				layout: { previewSize: 120 },
				sort: { field: 'status', direction: 'asc' },
			};

			mockGetCalypsoPreferences( {
				'hosting-dashboard-dataviews-view-sites': persistedView,
			} );

			const { Wrapper } = createTestWrapper();

			const { result } = renderHook( () => usePersistentView( { slug, defaultView } ), {
				wrapper: Wrapper,
			} );

			await waitFor( () => {
				expect( result.current.resetView ).toBeTruthy();
			} );

			const expectedUpdatePreferences = mockUpdateCalypsoPreferences( {
				'hosting-dashboard-dataviews-view-sites': null,
			} );

			act( () => {
				result.current.resetView?.();
			} );

			await waitFor( () => {
				expect( expectedUpdatePreferences.isDone() ).toBe( true );
			} );
		} );

		test( 'should clear transient properties from the current URL query params', async () => {
			const persistedView = {
				type: 'grid',
				layout: { previewSize: 120 },
				sort: { field: 'status', direction: 'asc' },
			};

			mockGetCalypsoPreferences( {
				'hosting-dashboard-dataviews-view-sites': persistedView,
			} );
			mockUpdateCalypsoPreferences();

			const { Wrapper, getRouter } = createTestWrapper();

			const queryParams = { 'current-param': 'current-value', page: 2, search: 'test' };
			const { result } = renderHook(
				() => usePersistentView( { slug, defaultView, queryParams } ),
				{
					wrapper: Wrapper,
				}
			);

			await waitFor( () => {
				expect( result.current.resetView ).toBeTruthy();
			} );

			act( () => {
				result.current.resetView?.();
			} );

			await waitFor( () => {
				const router = getRouter();
				expect( router?.state.location.search ).toEqual( {
					'current-param': 'current-value',
				} );
			} );
		} );
	} );

	describe( 'syncQueryParamFilters', () => {
		const queryParamFilterFields: QueryParamFilterField[] = [
			'site',
			{ field: 'renewalPayment', operator: 'is' },
		];

		async function renderSyncedView( queryParams: Record< string, unknown > ) {
			const { Wrapper, getRouter } = createTestWrapper();
			const { result } = renderHook(
				() =>
					usePersistentView( {
						slug,
						defaultView,
						queryParams,
						queryParamFilterFields,
						syncQueryParamFilters: true,
					} ),
				{ wrapper: Wrapper }
			);
			await waitFor( () => {
				expect( result.current.updateView ).toBeTruthy();
			} );
			return { result, getRouter };
		}

		test( 'should write a chosen filter to the URL query params without persisting it', async () => {
			mockGetCalypsoPreferences( {} );
			const updatePreferences = mockUpdateCalypsoPreferences();

			const { result, getRouter } = await renderSyncedView( { 'current-param': 'current-value' } );

			act( () => {
				result.current.updateView( {
					...result.current.view,
					filters: [
						{ field: 'site', operator: 'isAny', value: [ '123' ] },
						{ field: 'renewalPayment', operator: 'is', value: 'failed' },
					],
				} );
			} );

			await waitFor( () => {
				expect( getRouter().state.location.search ).toEqual( {
					'current-param': 'current-value',
					site: 123,
					renewalPayment: 'failed',
				} );
			} );
			expect( result.current.view.filters ).toEqual( [
				{ field: 'site', operator: 'isAny', value: [ '123' ] },
				{ field: 'renewalPayment', operator: 'is', value: 'failed' },
			] );
			expect( updatePreferences.isDone() ).toBe( false );
		} );

		test( 'should replace a filter value from the URL query params with the new one', async () => {
			mockGetCalypsoPreferences( {} );

			const { result, getRouter } = await renderSyncedView( { site: 123 } );

			act( () => {
				result.current.updateView( {
					...result.current.view,
					filters: [ { field: 'site', operator: 'isAny', value: [ '456' ] } ],
				} );
			} );

			await waitFor( () => {
				expect( getRouter().state.location.search ).toEqual( { site: 456 } );
			} );
			expect( result.current.view.filters ).toEqual( [
				{ field: 'site', operator: 'isAny', value: [ '456' ] },
			] );
		} );

		test( 'should persist a filter on several values and remove its query param', async () => {
			mockGetCalypsoPreferences( {} );
			const expectedUpdatePreferences = mockUpdateCalypsoPreferences( {
				'hosting-dashboard-dataviews-view-sites': {
					...defaultView,
					filters: [ { field: 'site', operator: 'isAny', value: [ '123', '456' ] } ],
				},
			} );

			const { result, getRouter } = await renderSyncedView( { site: 123 } );

			act( () => {
				result.current.updateView( {
					...result.current.view,
					filters: [ { field: 'site', operator: 'isAny', value: [ '123', '456' ] } ],
				} );
			} );

			await waitFor( () => {
				expect( getRouter().state.location.search ).toEqual( {} );
			} );
			await waitFor( () => {
				expect( expectedUpdatePreferences.isDone() ).toBe( true );
			} );
		} );

		test( 'should keep the persisted filter when the filter from the URL query params is unchanged', async () => {
			const persistedFilter = { field: 'site', operator: 'isAny', value: [ '1', '2' ] };
			mockGetCalypsoPreferences( {
				'hosting-dashboard-dataviews-view-sites': { ...defaultView, filters: [ persistedFilter ] },
			} );
			const newSort = { field: 'date', direction: 'desc' } as const;
			const expectedUpdatePreferences = mockUpdateCalypsoPreferences( {
				'hosting-dashboard-dataviews-view-sites': {
					...defaultView,
					sort: newSort,
					filters: [ persistedFilter ],
				},
			} );

			const { result } = await renderSyncedView( { site: 3 } );

			act( () => {
				result.current.updateView( { ...result.current.view, sort: newSort } );
			} );

			await waitFor( () => {
				expect( expectedUpdatePreferences.isDone() ).toBe( true );
			} );
		} );

		test( 'should never render a new page from the URL query params with the old filters', async () => {
			mockGetCalypsoPreferences( {} );

			const { Wrapper } = createTestWrapper();
			const renderedViews: View[] = [];
			const initialProps: { queryParams: Record< string, unknown > } = {
				queryParams: { site: 123 },
			};
			const { result, rerender } = renderHook(
				( { queryParams } ) => {
					const persistentView = usePersistentView( {
						slug,
						defaultView,
						queryParams,
						queryParamFilterFields,
						syncQueryParamFilters: true,
					} );
					useLayoutEffect( () => {
						renderedViews.push( persistentView.view );
					} );
					return persistentView;
				},
				{ wrapper: Wrapper, initialProps }
			);

			await waitFor( () => {
				expect( result.current.updateView ).toBeTruthy();
			} );

			rerender( { queryParams: { page: 2 } } );

			expect( result.current.view.page ).toBe( 2 );
			expect( renderedViews.filter( ( view ) => view.page === 2 && view.filters?.length ) ).toEqual(
				[]
			);
		} );

		test( 'should offer a reset that clears the filters from the URL query params', async () => {
			mockGetCalypsoPreferences( {} );
			mockUpdateCalypsoPreferences();

			const { result, getRouter } = await renderSyncedView( {
				'current-param': 'current-value',
				site: 123,
			} );

			await waitFor( () => {
				expect( result.current.resetView ).toBeTruthy();
			} );

			act( () => {
				result.current.resetView?.();
			} );

			await waitFor( () => {
				expect( getRouter().state.location.search ).toEqual( {
					'current-param': 'current-value',
				} );
			} );
		} );
	} );
} );
