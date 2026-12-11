/**
 * @vitest-environment jsdom
 */
import {
	createBrowserHistory,
	createRootRoute,
	createRoute,
	createRouter,
	Outlet,
	RouterProvider,
} from '@tanstack/react-router';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import { logToLogstash } from 'calypso/lib/logstash';
import { SidebarMenuItem } from '../../../components/sidebar-menu';
import { AnalyticsProvider, type AnalyticsClient } from '../../analytics';
import { DEAD_CLICK_TIMEOUT_MS, initDeadClickMonitor } from '../dead-click';

vi.mock( '@automattic/calypso-config', async ( importOriginal ) => {
	const actual = await importOriginal< typeof import( '@automattic/calypso-config' ) >();
	return {
		...actual,
		default: Object.assign(
			vi.fn( () => 'dashboard-production' ),
			actual.default
		),
	};
} );
vi.mock( 'calypso/lib/logstash', () => ( {
	logToLogstash: vi.fn(),
} ) );
vi.mock( '../../../utils/is-dashboard-backport', () => ( {
	isDashboardBackport: () => false,
} ) );

const mockedLogToLogstash = vi.mocked( logToLogstash );

let cleanup: () => void;

async function renderSidebar( analyticsClient: AnalyticsClient ) {
	window.history.replaceState( null, '', '/sites' );

	const rootRoute = createRootRoute( {
		component: () => (
			<AnalyticsProvider client={ analyticsClient }>
				<SidebarMenuItem to="/domains">Domains</SidebarMenuItem>
				<Outlet />
			</AnalyticsProvider>
		),
	} );
	const router = createRouter( {
		routeTree: rootRoute.addChildren( [
			createRoute( { getParentRoute: () => rootRoute, path: '/sites' } ),
			createRoute( { getParentRoute: () => rootRoute, path: '/domains' } ),
		] ),
		history: createBrowserHistory(),
	} );

	cleanup = initDeadClickMonitor( router );
	render( <RouterProvider router={ router } /> );
	await waitFor( () => expect( router.state.status ).toBe( 'idle' ) );

	return router;
}

const waitPastDeadClickTimeout = () =>
	new Promise( ( resolve ) => setTimeout( resolve, DEAD_CLICK_TIMEOUT_MS + 50 ) );

beforeEach( () => {
	vi.clearAllMocks();
} );

afterEach( () => {
	cleanup?.();
} );

describe( 'initDeadClickMonitor with the router', () => {
	test( 'stays quiet when a sidebar link navigates', async () => {
		const router = await renderSidebar( {
			recordTracksEvent: vi.fn(),
			recordPageView: vi.fn(),
		} );

		await userEvent.click( screen.getByRole( 'link', { name: 'Domains' } ) );
		await waitFor( () => expect( router.state.location.pathname ).toBe( '/domains' ) );
		await waitPastDeadClickTimeout();

		expect( mockedLogToLogstash ).not.toHaveBeenCalled();
	} );

	test( 'reports a sidebar link whose click is cancelled before the router handles it', async () => {
		const router = await renderSidebar( {
			recordTracksEvent: vi.fn(),
			recordPageView: vi.fn(),
		} );

		// The router's link handler bails out on a cancelled click, and so does the browser.
		const sidebar = screen.getByRole( 'link', { name: 'Domains' } ).parentElement!;
		const cancelClick = ( event: Event ) => event.preventDefault();
		sidebar.addEventListener( 'click', cancelClick, true );
		await userEvent.click( screen.getByRole( 'link', { name: 'Domains' } ) );
		await waitPastDeadClickTimeout();
		sidebar.removeEventListener( 'click', cancelClick, true );

		expect( router.state.location.pathname ).toBe( '/sites' );
		expect( mockedLogToLogstash ).toHaveBeenCalledTimes( 1 );
		expect( mockedLogToLogstash ).toHaveBeenCalledWith(
			expect.objectContaining( {
				properties: expect.objectContaining( {
					path: '/sites',
					href: '/domains',
					default_prevented: true,
					router_status: 'idle',
					errors: '',
				} ),
			} )
		);
	} );
} );
