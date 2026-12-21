import { PLAN_FREE, PLAN_JETPACK_FREE } from '@automattic/calypso-products';
import page from '@automattic/calypso-router';
import { browserLocation } from '@automattic/calypso-url';
import { isSupportSession } from 'calypso/lib/user/support-user-interop';
import wpcom from 'calypso/lib/wp';
import { fetchModuleList } from 'calypso/state/jetpack/modules/actions';
import getRawSite from 'calypso/state/selectors/get-raw-site';
import isDIFMLiteInProgress from 'calypso/state/selectors/is-difm-lite-in-progress';
import isDomainOnlySite from 'calypso/state/selectors/is-domain-only-site';
import isJetpackModuleActive from 'calypso/state/selectors/is-jetpack-module-active';
import wasEcommerceTrialSite from 'calypso/state/selectors/was-ecommerce-trial-site';
import wasUpgradedFromTrialSite from 'calypso/state/selectors/was-upgraded-from-trial-site';
import { requestSite } from 'calypso/state/sites/actions';
import {
	getSiteAdminUrl,
	getSiteId,
	getSitePlanSlug,
	isJetpackModuleActive as isJetpackModuleActiveViaSiteOption,
	isJetpackSite,
} from 'calypso/state/sites/selectors';

const REACHABILITY_TIMEOUT_MS = 5000;
const REACHABLE_CACHE_MS = 10 * 60 * 1000;

// Error codes for a site that answered but rejected the check: a firewall blocking XML-RPC, or a
// certificate chain that browsers complete but WordPress.com doesn't.
const REACHABLE_ERROR_CODES = [ 'xmlrpc_request_blocked', 'wpcom_ssl_verification_failed' ];

const reachableCacheKey = ( siteId ) => `stats-redirect-reachable-${ siteId }`;

function wasRecentlyReachable( siteId ) {
	try {
		const checkedAt = Number( window.sessionStorage.getItem( reachableCacheKey( siteId ) ) );
		return Date.now() - checkedAt < REACHABLE_CACHE_MS;
	} catch {
		return false;
	}
}

function rememberReachable( siteId ) {
	try {
		window.sessionStorage.setItem( reachableCacheKey( siteId ), String( Date.now() ) );
	} catch {}
}

/**
 * Whether WordPress.com can still reach a self-hosted site. A failed, slow or unrecognised check
 * counts as unreachable, since the classic page works either way.
 */
async function isSiteReachable( siteId ) {
	if ( wasRecentlyReachable( siteId ) ) {
		return true;
	}

	let timeoutId;
	const timeout = new Promise( ( resolve ) => {
		timeoutId = setTimeout( () => resolve( null ), REACHABILITY_TIMEOUT_MS );
	} );
	const check = wpcom.req
		.get( { path: `/jetpack-blogs/${ siteId }/test-connection`, apiVersion: '1.1' } )
		.catch( () => null );

	const result = await Promise.race( [ check, timeout ] );
	clearTimeout( timeoutId );

	const isReachable = Boolean(
		result?.connected || REACHABLE_ERROR_CODES.includes( result?.error_code )
	);

	if ( isReachable ) {
		rememberReachable( siteId );
	}

	return isReachable;
}

/**
 * Unlike `isJetpackSite`, this holds for a site WordPress.com has marked disconnected, which it
 * reports with `jetpack: false`.
 */
function isSelfHostedSite( state, siteId ) {
	const site = getRawSite( state, siteId );
	return Boolean( site?.jetpack_connection && ! site.options?.is_wpcom_atomic );
}

/**
 * Whether `siteSelection` keeps the site on a Calypso screen of its own whatever the route: an
 * expired eCommerce trial, a domain-only site or a DIFM build in progress.
 */
function isHeldOnOwnScreen( state, siteId ) {
	return (
		( wasEcommerceTrialSite( state, siteId ) &&
			! wasUpgradedFromTrialSite( state, siteId ) &&
			[ PLAN_FREE, PLAN_JETPACK_FREE ].includes( getSitePlanSlug( state, siteId ) ) ) ||
		isDomainOnlySite( state, siteId ) ||
		isDIFMLiteInProgress( state, siteId )
	);
}

/**
 * Stats now lives in wp-admin, which serves the same routes as this section behind
 * `admin.php?page=stats#!`, keyed by blog ID rather than slug. Links to these routes are still
 * in circulation (notifications, emails, bookmarks, the mobile apps' universal links), so send
 * them on to the equivalent wp-admin page. On a Premium Analytics site Jetpack translates the
 * `#!/stats/…` route to the new dashboard, so the redirect doesn't need to know which one runs.
 *
 * Support sessions stay here so Happiness Engineers can compare numbers with the classic page.
 *
 * Kept out of `controller.jsx`, which wp-admin Stats shares. Runs before `siteSelection`, so the
 * page the user came from stays up until wp-admin replaces it: selecting the site would first
 * switch Calypso to that site's layout.
 */
export default async function redirectToWpAdminStats( context, next ) {
	const { getState, dispatch } = context.store;

	// Read from boot rather than state: on a fresh load state learns of the session only after
	// this has run.
	if ( isSupportSession() ) {
		next();
		return;
	}

	// Without a site in the URL this section shows stats across all the user's sites, which
	// wp-admin, being per site, has no page for. Nor does it have a purchase or realtime page.
	if (
		! context.params.site ||
		context.pathname.startsWith( '/stats/purchase' ) ||
		context.pathname.startsWith( '/stats/realtime' )
	) {
		next();
		return;
	}

	let siteId = getSiteId( getState(), context.params.site );

	// Opened directly, the site may not be loaded yet. If it can't be, `siteSelection` handles it.
	if ( ! siteId ) {
		await dispatch( requestSite( context.params.site ) ).catch( () => null );

		if ( page.current !== context.path ) {
			return;
		}

		siteId = getSiteId( getState(), context.params.site );
	}

	const statsAdminUrl = getSiteAdminUrl( getState(), siteId, 'admin.php?page=stats' );

	if ( ! statsAdminUrl || isHeldOnOwnScreen( getState(), siteId ) ) {
		next();
		return;
	}

	// A Jetpack site with the Stats module off has no wp-admin Stats page; this section offers
	// to switch the module on instead. The module list usually isn't loaded yet on arrival, but the
	// site's own list of active modules is. Ask the site for the module list, which can be slow, only
	// when neither is known, and redirect only when the module is known to be on.
	let hasSiteAnswered = false;

	if ( isJetpackSite( getState(), siteId ) ) {
		let isStatsActive =
			isJetpackModuleActive( getState(), siteId, 'stats' ) ??
			isJetpackModuleActiveViaSiteOption( getState(), siteId, 'stats' );

		if ( isStatsActive === null ) {
			await dispatch( fetchModuleList( siteId ) );

			// The user may have moved on while the module list loaded.
			if ( page.current !== context.path ) {
				return;
			}

			isStatsActive = isJetpackModuleActive( getState(), siteId, 'stats' );
			// The module list comes from the site itself, so if it loaded, the site is up. If it didn't,
			// the module state is still unknown and this stays on the classic page below.
			hasSiteAnswered = isStatsActive !== null;
		}

		if ( isStatsActive !== true ) {
			next();
			return;
		}
	}

	// WordPress.com keeps a self-hosted site's details after its server is gone, so check the site
	// still answers before sending the user to it. The classic page reads stats from WordPress.com.
	if ( ! hasSiteAnswered && isSelfHostedSite( getState(), siteId ) ) {
		const isReachable = await isSiteReachable( siteId );

		if ( page.current !== context.path ) {
			return;
		}

		if ( ! isReachable ) {
			next();
			return;
		}
	}

	// Every site-scoped route ends in the site, which wp-admin Stats expects as a blog ID.
	const segments = context.pathname.replace( /\/+$/, '' ).split( '/' );
	segments[ segments.length - 1 ] = siteId;
	const query = context.querystring ? `?${ context.querystring }` : '';

	browserLocation.replace( `${ statsAdminUrl }#!${ segments.join( '/' ) }${ query }` );
}
