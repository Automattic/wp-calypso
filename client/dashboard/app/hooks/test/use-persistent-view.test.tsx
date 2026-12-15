/**
 * @vitest-environment jsdom
 */

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createRouter, RouterProvider, createRootRoute, createRoute } from '@tanstack/react-router';
import { act, renderHook, waitFor } from '@testing-library/react';
import nock from 'nock';
import { createContext, Suspense, useContext } from 'react';
import { usePersistentView, validateSortQueryParams } from '../use-persistent-view';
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

	describe( 'syncSortToQueryParams', () => {
		const persistedView = {
			type: 'grid',
			layout: { previewSize: 120 },
			sort: { field: 'name', direction: 'desc' },
		};

		test( 'should apply the sort from the URL query params over the persisted sort', async () => {
			mockGetCalypsoPreferences( {
				'hosting-dashboard-dataviews-view-sites': persistedView,
			} );

			const { Wrapper } = createTestWrapper();

			const queryParams = { sort: 'status', order: 'desc' };
			const { result } = renderHook(
				() => usePersistentView( { slug, defaultView, queryParams, syncSortToQueryParams: true } ),
				{ wrapper: Wrapper }
			);

			await waitFor( () => {
				expect( result.current.view.sort ).toEqual( { field: 'status', direction: 'desc' } );
			} );
		} );

		test( 'should ignore the sort in the URL query params unless opted in', async () => {
			mockGetCalypsoPreferences( {
				'hosting-dashboard-dataviews-view-sites': persistedView,
			} );

			const { Wrapper } = createTestWrapper();

			const queryParams = { sort: 'status', order: 'asc' };
			const { result } = renderHook(
				() => usePersistentView( { slug, defaultView, queryParams } ),
				{ wrapper: Wrapper }
			);

			await waitFor( () => {
				expect( result.current.view.sort ).toEqual( persistedView.sort );
			} );
		} );

		test( 'should write a changed sort to the URL query params and persist it', async () => {
			mockGetCalypsoPreferences( {} );
			const expectedUpdatePreferences = mockUpdateCalypsoPreferences( {
				'hosting-dashboard-dataviews-view-sites': {
					...defaultView,
					sort: { field: 'status', direction: 'desc' },
				},
			} );

			const { Wrapper, getRouter } = createTestWrapper();

			const queryParams = { 'current-param': 'current-value' };
			const { result } = renderHook(
				() => usePersistentView( { slug, defaultView, queryParams, syncSortToQueryParams: true } ),
				{ wrapper: Wrapper }
			);

			await waitFor( () => {
				expect( result.current.updateView ).toBeTruthy();
			} );

			act( () => {
				result.current.updateView( {
					...result.current.view,
					sort: { field: 'status', direction: 'desc' },
				} );
			} );

			await waitFor( () => {
				expect( getRouter().state.location.search ).toEqual( {
					'current-param': 'current-value',
					sort: 'status',
					order: 'desc',
				} );
			} );
			await waitFor( () => {
				expect( expectedUpdatePreferences.isDone() ).toBe( true );
			} );
		} );

		test( 'should offer a reset that clears the sort from the URL query params', async () => {
			mockGetCalypsoPreferences( {} );
			mockUpdateCalypsoPreferences();

			const { Wrapper, getRouter } = createTestWrapper();

			const queryParams = { 'current-param': 'current-value', sort: 'status', order: 'desc' };
			const { result } = renderHook(
				() => usePersistentView( { slug, defaultView, queryParams, syncSortToQueryParams: true } ),
				{ wrapper: Wrapper }
			);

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

describe( 'validateSortQueryParams', () => {
	test( 'should keep a sort field and a valid order', () => {
		expect( validateSortQueryParams( { sort: 'status', order: 'desc', other: 'x' } ) ).toEqual( {
			sort: 'status',
			order: 'desc',
		} );
	} );

	test( 'should drop an empty sort field and an unknown order', () => {
		expect( validateSortQueryParams( { sort: '', order: 'sideways' } ) ).toEqual( {
			sort: undefined,
			order: undefined,
		} );
	} );
} );
