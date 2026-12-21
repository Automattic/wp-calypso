/**
 * @vitest-environment jsdom
 */
import { isEnabled } from '@automattic/calypso-config';
import {
	createMemoryHistory,
	createRootRoute,
	createRoute,
	createRouter,
	Outlet,
	RouterProvider,
} from '@tanstack/react-router';
import { act, render, waitFor } from '@testing-library/react';
import { vi } from 'vitest';
import { completeNavigation, startNavigation } from 'calypso/lib/bilmur-spa/module';
import { trackNavigations } from '../bilmur-spa';
import { dashboardRedirect } from '../router/redirect';

vi.mock( '@automattic/calypso-config', async ( importOriginal ) => ( {
	...( await importOriginal< typeof import( '@automattic/calypso-config' ) >() ),
	isEnabled: vi.fn(),
} ) );

vi.mock( 'calypso/lib/bilmur-spa/module', () => ( {
	completeNavigation: vi.fn(),
	startNavigation: vi.fn(),
} ) );

async function renderRouter( initialPath = '/sites' ) {
	const rootRoute = createRootRoute( { component: Outlet } );
	const router = createRouter( {
		routeTree: rootRoute.addChildren( [
			createRoute( {
				getParentRoute: () => rootRoute,
				path: '/',
				beforeLoad: () => {
					throw dashboardRedirect( { to: '/sites' } );
				},
			} ),
			createRoute( { getParentRoute: () => rootRoute, path: '/sites' } ),
			createRoute( { getParentRoute: () => rootRoute, path: '/sites/$siteSlug' } ),
		] ),
		history: createMemoryHistory( { initialEntries: [ initialPath ] } ),
	} );

	trackNavigations( router );
	render( <RouterProvider router={ router } /> );
	await waitFor( () => expect( router.state.status ).toBe( 'idle' ) );

	return ( href: string ) => act( () => router.navigate( { href } ) );
}

const signalledNavigations = () =>
	vi.mocked( startNavigation ).mock.calls.map( ( [ name, path ] ) => [ name, path ] );
const startedKeys = () => vi.mocked( startNavigation ).mock.calls.map( ( [ , , key ] ) => key );
const completedKeys = () => vi.mocked( completeNavigation ).mock.calls.map( ( [ key ] ) => key );

describe( 'trackNavigations', () => {
	beforeEach( () => {
		vi.clearAllMocks();
		vi.mocked( isEnabled ).mockImplementation( ( feature ) => feature === 'bilmur-spa' );
	} );

	test( 'signals a navigation with its route id and path, and its completion once rendered', async () => {
		const navigate = await renderRouter();

		await navigate( '/sites/first.example?tab=general#details' );

		expect( signalledNavigations() ).toEqual( [
			[ '/sites/$siteSlug', '/sites/first.example?tab=general' ],
		] );
		expect( completedKeys() ).toEqual( startedKeys() );
	} );

	test( 'leaves out the page load, along with a redirect that happens during it', async () => {
		await renderRouter( '/' );

		expect( startNavigation ).not.toHaveBeenCalled();
		expect( completeNavigation ).not.toHaveBeenCalled();
	} );

	test( 'leaves out changes of search and hash', async () => {
		const navigate = await renderRouter();

		await navigate( '/sites?page=2' );
		await navigate( '/sites?page=2#details' );

		expect( startNavigation ).not.toHaveBeenCalled();
	} );

	test( 'signals a redirect as a navigation that replaces the one it interrupts', async () => {
		const navigate = await renderRouter();

		await navigate( '/' );

		expect( signalledNavigations() ).toEqual( [
			[ '/', '/' ],
			[ '/sites', '/sites' ],
		] );
		expect( completedKeys() ).toEqual( [ startedKeys()[ 1 ] ] );
	} );
} );
