/**
 * @vitest-environment jsdom
 */

import { queryClient } from '@automattic/api-queries';
import { createMemoryHistory, createRouter } from '@tanstack/react-router';
import nock from 'nock';
import { vi } from 'vitest';
import { appsRedirectRoute } from '../../../app-dotcom/routes/me/apps/route';
import { purchaseSettingsIndexRoute } from '../../../app-dotcom/routes/me/billing/purchases/purchase/route';
import { purchasesIndexRoute } from '../../../app-dotcom/routes/me/billing/purchases/route';
import { getAppsRedirectRoute } from '../../../app-dotcom/routes/me/get-apps/route';
import {
	mcpLegacyRedirectRoute,
	mcpLegacySubpageRedirectRoute,
} from '../../../app-dotcom/routes/me/mcp/route';
import { meRoute } from '../../../app-dotcom/routes/me/route';
import { createMeRoutes } from '../../../app-dotcom/routes/tree';
import { isDashboardBackport } from '../../../utils/is-dashboard-backport';
import { APP_CONTEXT_DEFAULT_CONFIG, type AppConfig } from '../../context';
import { rootRoute } from '../root';

vi.mock( '../../../utils/is-dashboard-backport', () => ( {
	isDashboardBackport: vi.fn( () => false ),
} ) );

const mockIsDashboardBackport = vi.mocked( isDashboardBackport );

const dashboardConfig: AppConfig = {
	...APP_CONTEXT_DEFAULT_CONFIG,
	supports: {
		...APP_CONTEXT_DEFAULT_CONFIG.supports,
		me: {
			billing: false,
			security: false,
			apps: false,
		},
		colorScheme: true,
		darkMode: true,
	},
};

type RouteLike = {
	path?: string;
	options?: unknown;
	children?: unknown[];
};

function getRouteOptionsPath( route: RouteLike ): string | undefined {
	if (
		route.options &&
		typeof route.options === 'object' &&
		'path' in route.options &&
		typeof route.options.path === 'string'
	) {
		return route.options.path;
	}
}

function getRouteChildren( route: unknown ): unknown[] {
	if ( ! route || typeof route !== 'object' || ! ( 'children' in route ) ) {
		return [];
	}

	return Array.isArray( route.children ) ? route.children : [];
}

function hasRoutePath( routes: unknown[], path: string ): boolean {
	return routes.some(
		( route ) =>
			typeof route === 'object' &&
			route !== null &&
			( getRouteOptionsPath( route ) === path ||
				( 'path' in route && route.path === path ) ||
				( 'children' in route && hasRoutePath( getRouteChildren( route ), path ) ) )
	);
}

// The notifications screen is a lazy route, so load it up front for the tests that navigate there.
beforeAll( () => import( '../../../app-dotcom/routes/me/notifications' ) );

beforeEach( () => {
	mockIsDashboardBackport.mockReturnValue( false );
	queryClient.clear();
	nock( 'https://public-api.wordpress.com' )
		.persist()
		.get( '/rest/v1.2/me/sites' )
		.query( true )
		.reply( 200, { sites: [] } );
} );

test( 'registers the appearance route in the Dashboard backport so deep links can redirect', () => {
	mockIsDashboardBackport.mockReturnValue( true );

	expect( hasRoutePath( createMeRoutes( dashboardConfig ), 'appearance' ) ).toBe( true );
} );

test( 'does not register the appearance route when dark mode is not supported', () => {
	expect(
		hasRoutePath(
			createMeRoutes( {
				...dashboardConfig,
				supports: {
					...dashboardConfig.supports,
					darkMode: false,
				},
			} ),
			'appearance'
		)
	).toBe( false );
} );

test( 'does not register the appearance route when color scheme is not supported', () => {
	expect(
		hasRoutePath(
			createMeRoutes( {
				...dashboardConfig,
				supports: {
					...dashboardConfig.supports,
					colorScheme: false,
					darkMode: true,
				},
			} ),
			'appearance'
		)
	).toBe( false );
} );

function validatePurchasesSearch( search: Record< string, unknown > ) {
	const validateSearch = purchasesIndexRoute.options.validateSearch as (
		search: Record< string, unknown >
	) => Record< string, unknown >;
	return validateSearch( search );
}

test( 'keeps a failed renewal payment filter on the purchases list', () => {
	expect( validatePurchasesSearch( { renewalPayment: 'failed' } ) ).toEqual(
		expect.objectContaining( { renewalPayment: 'failed' } )
	);
} );

test( 'drops other renewal payment values on the purchases list', () => {
	expect( validatePurchasesSearch( { renewalPayment: 'ok' } ) ).toEqual(
		expect.objectContaining( { renewalPayment: undefined } )
	);
} );

test( 'loads the purchase settings when the user cannot read media storage', async () => {
	const purchaseId = 123;
	const site = {
		ID: 456,
		slug: 'test-site.wordpress.com',
		URL: 'https://test-site.wordpress.com',
		name: 'Test Site',
	};

	nock( 'https://public-api.wordpress.com' )
		.get( `/rest/v1.2/upgrades/${ purchaseId }` )
		.query( true )
		.reply( 200, {
			ID: purchaseId,
			blog_id: site.ID,
			site_slug: site.slug,
			is_plan: true,
			is_jetpack_plan_or_product: false,
		} );

	nock( 'https://public-api.wordpress.com' )
		.get( `/rest/v1.1/sites/${ site.slug }` )
		.query( true )
		.reply( 200, site );

	nock( 'https://public-api.wordpress.com' )
		.get( `/rest/v1.1/sites/${ site.ID }/media-storage` )
		.query( true )
		.reply( 403, { error: 'unauthorized', message: 'User cannot view media storage limits' } );

	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	const loader = purchaseSettingsIndexRoute.options.loader as any;

	await expect(
		loader( { params: { purchaseId: String( purchaseId ) } } )
	).resolves.toBeUndefined();
} );

// A route that fails in `beforeLoad` leaves the routes below it pending, and the router never
// settles. The dashboard then swaps the error screen for its slow-navigation loader.
test( 'settles every match when the session is dead', async () => {
	const unauthenticated = {
		error: 'authorization_required',
		message: 'An active access token must be used to query information about the current user.',
	};

	nock( 'https://public-api.wordpress.com' )
		.get( '/rest/v1.1/me/two-step' )
		.query( true )
		.reply( 403, unauthenticated );

	nock( 'https://public-api.wordpress.com' )
		.get( '/rest/v1.1/me/settings' )
		.query( true )
		.reply( 403, unauthenticated );

	const router = createRouter( {
		routeTree: rootRoute.addChildren( createMeRoutes( dashboardConfig ) ),
		history: createMemoryHistory( { initialEntries: [ '/me/notifications' ] } ),
		context: { config: dashboardConfig },
	} );

	await router.load();

	expect( router.state.matches.map( ( { routeId, status } ) => [ routeId, status ] ) ).toEqual( [
		[ '__root__', 'success' ],
		[ '/me', 'error' ],
		[ '/me/notifications', 'success' ],
		[ '/me/notifications/', 'success' ],
	] );
} );

test( 'loads the page when only the two-step check fails', async () => {
	nock( 'https://public-api.wordpress.com' )
		.get( '/rest/v1.1/me/two-step' )
		.query( true )
		.reply( 500, { error: 'internal_error', message: 'Something went wrong.' } );

	nock( 'https://public-api.wordpress.com' )
		.get( '/rest/v1.1/me/settings' )
		.query( true )
		.reply( 200, {} );

	const router = createRouter( {
		routeTree: rootRoute.addChildren( createMeRoutes( dashboardConfig ) ),
		history: createMemoryHistory( { initialEntries: [ '/me/notifications' ] } ),
		context: { config: dashboardConfig },
	} );

	await router.load();

	expect( router.state.matches.map( ( { status } ) => status ) ).toEqual( [
		'success',
		'success',
		'success',
		'success',
	] );
} );

test( 'redirects to reauthorize when the two-step session has expired', async () => {
	nock( 'https://public-api.wordpress.com' )
		.get( '/rest/v1.1/me/two-step' )
		.query( true )
		.reply( 200, { two_step_reauthorization_required: true } );

	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	const beforeLoad = meRoute.options.beforeLoad as any;

	await expect( beforeLoad( { cause: 'enter' } ) ).rejects.toMatchObject( {
		options: {
			href: expect.stringContaining( '/me/reauth-required' ),
			reloadDocument: true,
		},
	} );
} );

test.each( [ appsRedirectRoute, getAppsRedirectRoute ] )(
	'redirects $options.path to the apps landing page',
	( route ) => {
		// eslint-disable-next-line @typescript-eslint/no-explicit-any
		const beforeLoad = route.options.beforeLoad as any;

		expect( () => beforeLoad() ).toThrow(
			expect.objectContaining( {
				options: expect.objectContaining( {
					href: 'https://apps.wordpress.com/',
					reloadDocument: true,
				} ),
			} )
		);
	}
);

function getRedirectTarget( beforeLoad: unknown, args: unknown ) {
	try {
		( beforeLoad as ( args: unknown ) => void )( args );
	} catch ( error ) {
		return ( error as { options?: { to?: string } } ).options?.to;
	}
}

test( 'redirects the legacy /me/mcp path to the AI and MCP screen', () => {
	expect( getRedirectTarget( mcpLegacyRedirectRoute.options.beforeLoad, {} ) ).toBe(
		'/me/preferences/mcp'
	);
} );

test.each( [
	[ 'read', '/me/preferences/mcp/read' ],
	[ 'write', '/me/preferences/mcp/write' ],
	[ 'mcp-sites', '/me/preferences/mcp/mcp-sites' ],
	[ 'add-site', '/me/preferences/mcp/mcp-sites' ],
	[ 'setup', '/me/preferences/mcp/setup' ],
	[ 'unknown', '/me/preferences/mcp' ],
] )( 'redirects the legacy /me/mcp/%s path to %s', ( splat, to ) => {
	expect(
		getRedirectTarget( mcpLegacySubpageRedirectRoute.options.beforeLoad, {
			params: { _splat: splat },
		} )
	).toBe( to );
} );
