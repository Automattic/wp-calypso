/**
 * @vitest-environment jsdom
 */
import page from '@automattic/calypso-router';
import { browserLocation } from '@automattic/calypso-url';
import { vi } from 'vitest';
import { isSupportSession } from 'calypso/lib/user/support-user-interop';
import wpcom from 'calypso/lib/wp';
import redirectToWpAdminStats from '../redirect-to-wp-admin-stats';

vi.mock( '@automattic/calypso-router', () =>
	( ( m ) => ( { ...m, default: m } ) )( { current: '' } )
);
vi.mock( 'calypso/lib/user/support-user-interop', () => ( { isSupportSession: vi.fn() } ) );
vi.mock( 'calypso/lib/wp', () => ( { default: { req: { get: vi.fn() } } } ) );
vi.mock( 'calypso/state/jetpack/modules/actions', () => ( {
	fetchModuleList: ( siteId ) => ( { type: 'FETCH_MODULE_LIST', siteId } ),
} ) );
vi.mock( 'calypso/state/sites/actions', () => ( {
	requestSite: ( siteFragment ) => ( { type: 'REQUEST_SITE', siteFragment } ),
} ) );

const SITE_ID = 123;
const ADMIN_URL = 'https://example.com/wp-admin/';
const STATS_URL = `${ ADMIN_URL }admin.php?page=stats`;

function makeState( {
	siteLoaded = true,
	jetpack,
	statsModuleActive,
	adminUrl,
	siteOptions,
	siteProps,
} ) {
	return {
		sites: {
			items: siteLoaded
				? {
						[ SITE_ID ]: {
							ID: SITE_ID,
							URL: 'https://example.com',
							jetpack,
							jetpack_connection: jetpack,
							options: { admin_url: adminUrl, ...siteOptions },
							...siteProps,
						},
					}
				: {},
		},
		jetpack: {
			modules: {
				items:
					statsModuleActive === undefined
						? {}
						: { [ SITE_ID ]: { stats: { active: statsModuleActive } } },
			},
		},
	};
}

// `siteLoaded` is whether the site is in state on arrival, and `siteLoadable` whether requesting it
// succeeds. `fetchedStatsModuleActive` is what the module list request finds: undefined when it fails.
function makeContext( {
	pathname = '/stats/day/example.com',
	querystring = '',
	site = 'example.com',
	siteLoaded = true,
	siteLoadable = true,
	jetpack = false,
	statsModuleActive,
	fetchedStatsModuleActive,
	adminUrl = ADMIN_URL,
	siteOptions,
	siteProps,
} = {} ) {
	const siteState = { jetpack, adminUrl, siteOptions, siteProps };
	let state = makeState( { ...siteState, siteLoaded, statsModuleActive } );

	page.current = pathname;

	return {
		path: pathname,
		pathname,
		querystring,
		params: { site },
		store: {
			getState: () => state,
			dispatch: vi.fn( async ( action ) => {
				if ( action.type === 'REQUEST_SITE' ) {
					if ( ! siteLoadable ) {
						throw new Error( 'unknown_blog' );
					}
					state = makeState( { ...siteState, statsModuleActive } );
				}
				if ( action.type === 'FETCH_MODULE_LIST' ) {
					state = makeState( { ...siteState, statsModuleActive: fetchedStatsModuleActive } );
				}
			} ),
		},
	};
}

describe( 'redirectToWpAdminStats()', () => {
	let replace;
	let next;

	beforeEach( () => {
		vi.clearAllMocks();
		isSupportSession.mockReturnValue( false );
		wpcom.req.get.mockResolvedValue( { connected: true } );
		window.sessionStorage.clear();
		replace = vi.spyOn( browserLocation, 'replace' ).mockImplementation( () => {} );
		next = vi.fn();
	} );

	afterEach( () => {
		vi.restoreAllMocks();
	} );

	test( 'sends the traffic page to wp-admin Stats, keyed by blog ID', async () => {
		const context = makeContext();

		await redirectToWpAdminStats( context, next );

		expect( replace ).toHaveBeenCalledWith( `${ STATS_URL }#!/stats/day/${ SITE_ID }` );
		expect( next ).not.toHaveBeenCalled();
		expect( context.store.dispatch ).not.toHaveBeenCalled();
	} );

	test( 'keeps the rest of the route and the query string', async () => {
		await redirectToWpAdminStats(
			makeContext( {
				pathname: '/stats/week/referrers/example.com',
				querystring: 'chartStart=2026-10-01&sb=1',
			} ),
			next
		);

		expect( replace ).toHaveBeenCalledWith(
			`${ STATS_URL }#!/stats/week/referrers/${ SITE_ID }?chartStart=2026-10-01&sb=1`
		);
	} );

	test( 'ignores a trailing slash', async () => {
		await redirectToWpAdminStats(
			makeContext( { pathname: '/stats/post/42/example.com/' } ),
			next
		);

		expect( replace ).toHaveBeenCalledWith( `${ STATS_URL }#!/stats/post/42/${ SITE_ID }` );
	} );

	test( 'leaves support sessions on the classic page', async () => {
		isSupportSession.mockReturnValue( true );

		await redirectToWpAdminStats( makeContext(), next );

		expect( next ).toHaveBeenCalled();
		expect( replace ).not.toHaveBeenCalled();
	} );

	test( 'leaves the all-sites overview on the classic page', async () => {
		await redirectToWpAdminStats( makeContext( { pathname: '/stats/day', site: null } ), next );

		expect( next ).toHaveBeenCalled();
		expect( replace ).not.toHaveBeenCalled();
	} );

	test( 'leaves the purchase page on the classic page', async () => {
		await redirectToWpAdminStats(
			makeContext( { pathname: '/stats/purchase/example.com' } ),
			next
		);

		expect( next ).toHaveBeenCalled();
		expect( replace ).not.toHaveBeenCalled();
	} );

	test( 'leaves the realtime page on the classic page', async () => {
		await redirectToWpAdminStats(
			makeContext( { pathname: '/stats/realtime/example.com' } ),
			next
		);

		expect( next ).toHaveBeenCalled();
		expect( replace ).not.toHaveBeenCalled();
	} );

	test( 'loads a site that is not in state yet before redirecting', async () => {
		const context = makeContext( { siteLoaded: false } );

		await redirectToWpAdminStats( context, next );

		expect( context.store.dispatch ).toHaveBeenCalledWith( {
			type: 'REQUEST_SITE',
			siteFragment: 'example.com',
		} );
		expect( replace ).toHaveBeenCalledWith( `${ STATS_URL }#!/stats/day/${ SITE_ID }` );
	} );

	test( 'hands over to site selection when the site cannot be loaded', async () => {
		await redirectToWpAdminStats( makeContext( { siteLoaded: false, siteLoadable: false } ), next );

		expect( next ).toHaveBeenCalled();
		expect( replace ).not.toHaveBeenCalled();
	} );

	test( 'does nothing when the user navigates away while the site loads', async () => {
		const context = makeContext( { siteLoaded: false } );
		const loadSite = context.store.dispatch.getMockImplementation();
		context.store.dispatch.mockImplementation( async ( action ) => {
			await loadSite( action );
			page.current = '/home/example.com';
		} );

		await redirectToWpAdminStats( context, next );

		expect( replace ).not.toHaveBeenCalled();
		expect( next ).not.toHaveBeenCalled();
	} );

	test( 'stays when the site has no known wp-admin address', async () => {
		await redirectToWpAdminStats( makeContext( { adminUrl: null } ), next );

		expect( next ).toHaveBeenCalled();
		expect( replace ).not.toHaveBeenCalled();
	} );

	test( 'stays for a Jetpack site with the Stats module off', async () => {
		const context = makeContext( { jetpack: true, statsModuleActive: false } );

		await redirectToWpAdminStats( context, next );

		expect( next ).toHaveBeenCalled();
		expect( replace ).not.toHaveBeenCalled();
		expect( context.store.dispatch ).not.toHaveBeenCalled();
	} );

	test( 'redirects a Jetpack site with the Stats module on', async () => {
		await redirectToWpAdminStats( makeContext( { jetpack: true, statsModuleActive: true } ), next );

		expect( replace ).toHaveBeenCalledWith( `${ STATS_URL }#!/stats/day/${ SITE_ID }` );
	} );

	test( 'redirects a Jetpack site whose own module list has Stats on, without asking for it', async () => {
		const context = makeContext( {
			jetpack: true,
			siteOptions: { active_modules: [ 'stats' ] },
		} );

		await redirectToWpAdminStats( context, next );

		expect( replace ).toHaveBeenCalledWith( `${ STATS_URL }#!/stats/day/${ SITE_ID }` );
		expect( context.store.dispatch ).not.toHaveBeenCalled();
	} );

	test( 'stays for a Jetpack site whose own module list has Stats off, without asking for it', async () => {
		const context = makeContext( { jetpack: true, siteOptions: { active_modules: [] } } );

		await redirectToWpAdminStats( context, next );

		expect( next ).toHaveBeenCalled();
		expect( replace ).not.toHaveBeenCalled();
		expect( context.store.dispatch ).not.toHaveBeenCalled();
	} );

	test( 'trusts a loaded module list over the site option', async () => {
		await redirectToWpAdminStats(
			makeContext( {
				jetpack: true,
				statsModuleActive: false,
				siteOptions: { active_modules: [ 'stats' ] },
			} ),
			next
		);

		expect( next ).toHaveBeenCalled();
		expect( replace ).not.toHaveBeenCalled();
	} );

	test( 'asks for the module list before redirecting a Jetpack site it has not loaded', async () => {
		const context = makeContext( { jetpack: true, fetchedStatsModuleActive: true } );

		await redirectToWpAdminStats( context, next );

		expect( context.store.dispatch ).toHaveBeenCalledWith( {
			type: 'FETCH_MODULE_LIST',
			siteId: SITE_ID,
		} );
		expect( replace ).toHaveBeenCalledWith( `${ STATS_URL }#!/stats/day/${ SITE_ID }` );
	} );

	test( 'does nothing when the user navigates away while the module list loads', async () => {
		const context = makeContext( { jetpack: true, fetchedStatsModuleActive: true } );
		const fetchModules = context.store.dispatch.getMockImplementation();
		context.store.dispatch.mockImplementation( async ( action ) => {
			await fetchModules( action );
			page.current = '/home/example.com';
		} );

		await redirectToWpAdminStats( context, next );

		expect( replace ).not.toHaveBeenCalled();
		expect( next ).not.toHaveBeenCalled();
	} );

	test( 'stays when the fetched module list has Stats off', async () => {
		await redirectToWpAdminStats(
			makeContext( { jetpack: true, fetchedStatsModuleActive: false } ),
			next
		);

		expect( next ).toHaveBeenCalled();
		expect( replace ).not.toHaveBeenCalled();
	} );

	test( 'stays when the module list cannot be loaded', async () => {
		await redirectToWpAdminStats( makeContext( { jetpack: true } ), next );

		expect( next ).toHaveBeenCalled();
		expect( replace ).not.toHaveBeenCalled();
	} );

	test.each( [
		[ 'it did not answer', () => ( { connected: false, inconclusive: true } ) ],
		[ 'WordPress.com has no connection for it', () => ( { connected: false } ) ],
		[ 'it could not be checked', () => Promise.reject( new Error( 'unauthorized' ) ) ],
		[
			'the check failed for an unknown reason',
			() => ( { connected: false, error_code: 'other' } ),
		],
	] )( 'keeps a self-hosted site on this page when %s', async ( _, connectionTest ) => {
		wpcom.req.get.mockImplementation( async () => connectionTest() );

		await redirectToWpAdminStats( makeContext( { jetpack: true, statsModuleActive: true } ), next );

		expect( wpcom.req.get ).toHaveBeenCalledWith( {
			path: `/jetpack-blogs/${ SITE_ID }/test-connection`,
			apiVersion: '1.1',
		} );
		expect( next ).toHaveBeenCalled();
		expect( replace ).not.toHaveBeenCalled();
	} );

	test.each( [
		[ 'rejected the check', () => ( { connected: false, error_code: 'xmlrpc_request_blocked' } ) ],
		[
			'failed the certificate check',
			() => ( { connected: false, error_code: 'wpcom_ssl_verification_failed' } ),
		],
	] )( 'redirects a self-hosted site that %s', async ( _, connectionTest ) => {
		wpcom.req.get.mockImplementation( async () => connectionTest() );

		await redirectToWpAdminStats( makeContext( { jetpack: true, statsModuleActive: true } ), next );

		expect( replace ).toHaveBeenCalledWith( `${ STATS_URL }#!/stats/day/${ SITE_ID }` );
	} );

	test( 'keeps a self-hosted site whose check takes too long on this page', async () => {
		vi.useFakeTimers();
		wpcom.req.get.mockReturnValue( new Promise( () => {} ) );

		const redirect = redirectToWpAdminStats(
			makeContext( { jetpack: true, statsModuleActive: true } ),
			next
		);
		await vi.advanceTimersByTimeAsync( 5000 );
		await redirect;
		vi.useRealTimers();

		expect( next ).toHaveBeenCalled();
		expect( replace ).not.toHaveBeenCalled();
	} );

	test( 'does not check a self-hosted site whose module list it just loaded from the site', async () => {
		await redirectToWpAdminStats(
			makeContext( { jetpack: true, fetchedStatsModuleActive: true } ),
			next
		);

		expect( wpcom.req.get ).not.toHaveBeenCalled();
		expect( replace ).toHaveBeenCalledWith( `${ STATS_URL }#!/stats/day/${ SITE_ID }` );
	} );

	test( 'checks a reachable self-hosted site once every 10 minutes', async () => {
		vi.useFakeTimers();
		const redirect = () =>
			redirectToWpAdminStats( makeContext( { jetpack: true, statsModuleActive: true } ), next );

		await redirect();
		await redirect();
		expect( wpcom.req.get ).toHaveBeenCalledTimes( 1 );
		expect( replace ).toHaveBeenCalledTimes( 2 );

		vi.advanceTimersByTime( 10 * 60 * 1000 );
		await redirect();
		vi.useRealTimers();

		expect( wpcom.req.get ).toHaveBeenCalledTimes( 2 );
	} );

	test( 'does not check an Atomic site', async () => {
		await redirectToWpAdminStats(
			makeContext( {
				jetpack: true,
				statsModuleActive: true,
				siteOptions: { is_wpcom_atomic: true },
			} ),
			next
		);

		expect( wpcom.req.get ).not.toHaveBeenCalled();
		expect( replace ).toHaveBeenCalledWith( `${ STATS_URL }#!/stats/day/${ SITE_ID }` );
	} );

	test( 'checks a self-hosted site WordPress.com has marked disconnected', async () => {
		wpcom.req.get.mockResolvedValue( { connected: false } );

		await redirectToWpAdminStats(
			makeContext( { jetpack: false, siteProps: { jetpack_connection: true } } ),
			next
		);

		expect( next ).toHaveBeenCalled();
		expect( replace ).not.toHaveBeenCalled();
	} );

	test( 'does nothing when the user navigates away during the check', async () => {
		wpcom.req.get.mockImplementation( async () => {
			page.current = '/home/example.com';
			return { connected: false, inconclusive: true };
		} );

		await redirectToWpAdminStats( makeContext( { jetpack: true, statsModuleActive: true } ), next );

		expect( replace ).not.toHaveBeenCalled();
		expect( next ).not.toHaveBeenCalled();
	} );

	test.each( [
		[ 'a domain-only site', { siteOptions: { is_domain_only: true } } ],
		[ 'a DIFM site being built', { siteOptions: { is_difm_lite_in_progress: true } } ],
		[
			'a site whose eCommerce trial expired',
			{ siteProps: { was_ecommerce_trial: true, plan: { product_slug: 'free_plan' } } },
		],
	] )( 'leaves %s to site selection', async ( _, site ) => {
		await redirectToWpAdminStats( makeContext( site ), next );

		expect( next ).toHaveBeenCalled();
		expect( replace ).not.toHaveBeenCalled();
	} );
} );
