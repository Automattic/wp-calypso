/**
 * @vitest-environment jsdom
 */

import { type Mock, vi } from 'vitest';
import type * as BilmurSpaCalypsoRouter from '../calypso-router';
import type * as BilmurSpaMainApp from '../main-app';
import type * as BilmurSpaModule from '../module';
import type { Context } from '@automattic/calypso-router';

vi.mock( '@automattic/calypso-config', () => {
	const config = ( key: string ) => ( key === 'bilmur_spa_url' ? '/bilmur-spa.min.js' : '' );
	config.isEnabled = ( feature: string ) => feature === 'bilmur-spa';
	return { __esModule: true, default: config };
} );

vi.mock( 'calypso/sections-helper', () => ( {
	getSections: () => [
		{ name: 'account', paths: [ '/me/account' ] },
		{ name: 'disabled', paths: [ '/me/disabled' ] },
		{ name: 'me', paths: [ '/me' ] },
		{
			name: 'reader',
			paths: [ '/reader/feeds/[^\\/]+', '/reader', '/tag', '/([a-z]{2,3}|[a-z]{2}-[a-z]{2})/tag' ],
		},
		{ name: 'root', paths: [ '/' ] },
	],
} ) );

vi.mock( 'calypso/sections-filter', () => ( {
	__esModule: true,
	default: ( section: { name: string } ) => section.name !== 'disabled',
} ) );

describe( 'bilmur-spa main app', () => {
	let lib: typeof BilmurSpaMainApp;
	let trackNavigationComplete: ( typeof BilmurSpaCalypsoRouter )[ 'trackNavigationComplete' ];
	let loadBilmurSpa: ( typeof BilmurSpaModule )[ 'loadBilmurSpa' ];
	let module: {
		init: Mock;
		startNavigation: Mock;
		completeNavigation: Mock;
		setRouteName?: Mock;
	};
	let importModule: Mock;

	// What the router does with a path: run the middleware, then the route's own handlers.
	function navigate( canonicalPath: string, init = false ) {
		const context = { canonicalPath, init } as unknown as Context;
		const next = vi.fn();
		lib.trackNavigationStart( context, next );
		expect( next ).toHaveBeenCalledTimes( 1 );
		return context;
	}

	// What rendering the layout of the route that matched `routePattern` does once it's in the DOM.
	function commit( context: Context, routePattern?: string ) {
		context.currentRoutePattern = routePattern;
		trackNavigationComplete(
			context.bilmurNavigationKey,
			context.bilmurGetMatchedRouteName?.( context )
		);
	}

	async function loadAndCommitPageLoad() {
		await loadBilmurSpa( importModule );
		commit( navigate( '/reader', true ) );
	}

	beforeEach( async () => {
		// The library keeps its state at the module level.
		vi.resetModules();
		lib = await import( '../main-app' );
		( { trackNavigationComplete } = await import( '../calypso-router' ) );
		( { loadBilmurSpa } = await import( '../module' ) );
		module = {
			init: vi.fn(),
			startNavigation: vi.fn(),
			completeNavigation: vi.fn(),
			setRouteName: vi.fn(),
		};
		importModule = vi.fn().mockResolvedValue( module );
		document.head.innerHTML = '<meta id="bilmur" data-provider="wordpress.com" />';
	} );

	afterEach( () => {
		document.head.innerHTML = '';
	} );

	it( 'signals a navigation with the path of its section, and its completion once the route is in the DOM', async () => {
		await loadAndCommitPageLoad();

		const context = navigate( '/me/account?tab=profile#details' );
		commit( context );

		expect( module.startNavigation ).toHaveBeenCalledTimes( 1 );
		expect( module.startNavigation ).toHaveBeenCalledWith(
			'/me/account/*',
			'/me/account?tab=profile',
			expect.any( Object )
		);
		expect( module.completeNavigation ).toHaveBeenCalledWith(
			module.startNavigation.mock.calls[ 0 ][ 2 ]
		);
	} );

	it.each( [
		[ '/me/disabled', '/me/*' ],
		[ '/reader/feeds/123', '/reader/feeds/*' ],
		[ '/fr/tag/photography', '/tag/*' ],
		[ '/abc/tag/photography', '/*' ],
		[ '/', '/' ],
		[ '/nowhere', 'unknown' ],
	] )( 'names a navigation to %s "%s" when it starts', async ( path, routeName ) => {
		await loadAndCommitPageLoad();

		navigate( path );

		expect( module.startNavigation ).toHaveBeenCalledWith( routeName, path, expect.any( Object ) );
	} );

	it.each( [
		[ '/me/account/:tab(profile|privacy)?', '/me/account/:tab?' ],
		[ '/:lang(en|fr)?/reader/feeds/:feed_id(\\d+)', '/reader/feeds/:feed_id' ],
		[ '/me/concierge/:siteSlug/*', '/me/concierge/:siteSlug/*' ],
	] )( 'renames a navigation that the route %s handles "%s"', async ( routePattern, routeName ) => {
		await loadAndCommitPageLoad();

		commit( navigate( '/me/account' ), routePattern );

		const navigationKey = module.startNavigation.mock.calls[ 0 ][ 2 ];
		expect( module.setRouteName ).toHaveBeenCalledWith( routeName, navigationKey );
		expect( module.setRouteName?.mock.invocationCallOrder[ 0 ] ).toBeLessThan(
			module.completeNavigation.mock.invocationCallOrder[ 0 ]
		);
	} );

	it.each( [ [ '/^\\/me(\\/.*)?$/' ], [ undefined ] ] )(
		'leaves a navigation with the name of its section when the last route to match is %s',
		async ( routePattern ) => {
			await loadAndCommitPageLoad();

			commit( navigate( '/me' ), routePattern );

			expect( module.setRouteName ).not.toHaveBeenCalled();
			expect( module.completeNavigation ).toHaveBeenCalledTimes( 1 );
		}
	);

	it( 'completes a navigation that a version of the module without setRouteName() cannot rename', async () => {
		delete module.setRouteName;
		await loadAndCommitPageLoad();

		commit( navigate( '/me/account' ), '/me/account' );

		expect( module.completeNavigation ).toHaveBeenCalledWith(
			module.startNavigation.mock.calls[ 0 ][ 2 ]
		);
	} );

	it( 'leaves out the page load, along with a redirect that happens before anything is in the DOM', async () => {
		await loadBilmurSpa( importModule );

		navigate( '/', true );
		commit( navigate( '/reader' ) );

		expect( module.startNavigation ).not.toHaveBeenCalled();
		expect( module.completeNavigation ).not.toHaveBeenCalled();
	} );

	it( 'counts a path that is dispatched again as the same navigation', async () => {
		await loadAndCommitPageLoad();

		navigate( '/me' );
		commit( navigate( '/me#details' ) );

		expect( module.startNavigation ).toHaveBeenCalledTimes( 1 );
		expect( module.completeNavigation ).toHaveBeenCalledWith(
			module.startNavigation.mock.calls[ 0 ][ 2 ]
		);
	} );

	it( 'carries on with the navigation when the module throws', async () => {
		await loadAndCommitPageLoad();
		module.startNavigation.mockImplementation( () => {
			throw new Error( 'broken' );
		} );
		module.setRouteName?.mockImplementation( () => {
			throw new Error( 'broken' );
		} );
		module.completeNavigation.mockImplementation( () => {
			throw new Error( 'broken' );
		} );

		const context = navigate( '/me' );

		expect( () => commit( context, '/me' ) ).not.toThrow();
	} );
} );
