/**
 * @vitest-environment jsdom
 */
import {
	createMemoryHistory,
	createRootRoute,
	createRoute,
	createRouter,
	Outlet,
	RouterProvider,
} from '@tanstack/react-router';
import { act, render, screen } from '@testing-library/react';
import SidebarNavigator from '../index';

function Sidebar() {
	return (
		<>
			<SidebarNavigator>
				<SidebarNavigator.Screen path="/">
					<div>Sites menu</div>
				</SidebarNavigator.Screen>
				<SidebarNavigator.Screen path="/sites/$siteSlug">
					<div>Back to Sites</div>
				</SidebarNavigator.Screen>
			</SidebarNavigator>
			<Outlet />
		</>
	);
}

test( 'a new screen starts scrolled to the top', async () => {
	const rootRoute = createRootRoute( { component: Sidebar } );
	const indexRoute = createRoute( { getParentRoute: () => rootRoute, path: '/' } );
	const siteRoute = createRoute( { getParentRoute: () => rootRoute, path: '/sites/$siteSlug' } );
	const router = createRouter( {
		routeTree: rootRoute.addChildren( [ indexRoute, siteRoute ] ),
		history: createMemoryHistory( { initialEntries: [ '/' ] } ),
		scrollRestoration: true,
	} );
	const { container } = render( <RouterProvider router={ router } /> );
	await screen.findByText( 'Sites menu' );
	const scroller = container.querySelector( '.dashboard-sidebar-navigator' ) as HTMLElement;
	scroller.scrollTop = 300;
	scroller.dispatchEvent( new Event( 'scroll' ) );
	expect( scroller.scrollTop ).toBe( 300 );
	await act( () => router.navigate( { to: '/sites/$siteSlug', params: { siteSlug: 'a' } } ) );
	await screen.findByText( 'Back to Sites' );
	expect( scroller.scrollTop ).toBe( 0 );
} );
