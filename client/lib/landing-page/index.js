import pageRouter from '@automattic/calypso-router';
import { browserLocation } from '@automattic/calypso-url';
import { dashboardLink } from 'calypso/dashboard/utils/link';
import { bumpStat } from 'calypso/lib/analytics/mc';
import { fetchPreferences } from 'calypso/state/preferences/actions';
import { hasReceivedRemotePreferences } from 'calypso/state/preferences/selectors';
import getIsSubscriptionOnly from 'calypso/state/selectors/get-is-subscription-only';
import getPrimarySiteId from 'calypso/state/selectors/get-primary-site-id';
import { requestSite } from 'calypso/state/sites/actions';
import {
	canCurrentUserUseCustomerHome,
	getSite,
	getSiteSlug,
	getSiteAdminUrl,
	isAdminInterfaceWPAdmin,
	isJetpackSite,
} from 'calypso/state/sites/selectors';
import { hasReadersAsLandingPage } from 'calypso/state/sites/selectors/has-reader-as-landing-page';
import { hasSitesAsLandingPage } from 'calypso/state/sites/selectors/has-sites-as-landing-page';

// Helper thunk that ensures that the requested site info is fetched into Redux state before we
// continue working with it.
// The `siteSelection` handler in `my-sites/controller` contains similar code.
// Returns the site only when this call fetched it.
const waitForSite = ( siteId ) => async ( dispatch, getState ) => {
	if ( getSite( getState(), siteId ) ) {
		return;
	}

	try {
		return await dispatch( requestSite( siteId ) );
	} catch {
		// if the fetching of site info fails, return gracefully and proceed to redirect to Reader
	}
};

// Helper thunk that ensures that the user preferences has been fetched into Redux state before we
// continue working with it.
const waitForPrefs = () => async ( dispatch, getState ) => {
	if ( hasReceivedRemotePreferences( getState() ) ) {
		return;
	}

	try {
		await dispatch( fetchPreferences() );
	} catch {
		// if the fetching of preferences fails, return gracefully and proceed to the next landing page candidate
	}
};

/**
 * Returns the Dashboard URL of a site that WordPress.com couldn't reach, or null otherwise.
 * The site's wp-admin is on the same address, so it won't open either.
 * @param {Object|undefined} site Site that `requestSite` resolved to
 * @returns {string|null}
 */
export function getUnreachableSiteDashboardLink( site ) {
	// The Dashboard only lets administrators manage a site.
	if (
		! site?.__inaccessible_jetpack_error ||
		! site.slug ||
		! site.capabilities?.manage_options
	) {
		return null;
	}
	return dashboardLink( `/sites/${ site.slug }` );
}

const getSitesLink = () => {
	bumpStat( 'landing-page', 'sites' );
	bumpStat( 'dashboard-redirect', 'landing-page' );
	return dashboardLink( '/sites' );
};

// Resolves the account's normal landing destination. Needs a booted Calypso store.
export async function getLoggedInLandingPage( { dispatch, getState } ) {
	await dispatch( waitForPrefs() );
	const useSitesAsLandingPage = hasSitesAsLandingPage( getState() );

	if ( useSitesAsLandingPage ) {
		return getSitesLink();
	}

	const useReaderAsLandingPage = hasReadersAsLandingPage( getState() );

	if ( useReaderAsLandingPage ) {
		bumpStat( 'landing-page', 'reader' );
		return '/reader';
	}

	// determine the primary site ID (it's a property of "current user" object) and then
	// ensure that the primary site info is loaded into Redux before proceeding.
	const primarySiteId = getPrimarySiteId( getState() );
	const fetchedSite = await dispatch( waitForSite( primarySiteId ) );
	const primarySiteSlug = getSiteSlug( getState(), primarySiteId );

	if ( ! primarySiteSlug ) {
		if ( getIsSubscriptionOnly( getState() ) ) {
			bumpStat( 'landing-page', 'reader' );
			return '/reader';
		}

		// there is no primary site or the site info couldn't be fetched. Redirect to Sites Dashboard.
		return getSitesLink();
	}

	const isCustomerHomeEnabled = canCurrentUserUseCustomerHome( getState(), primarySiteId );

	if ( isCustomerHomeEnabled ) {
		if ( isAdminInterfaceWPAdmin( getState(), primarySiteId ) ) {
			// A site already in state may have become unreachable since. Simple sites always respond.
			const site =
				fetchedSite ??
				( isJetpackSite( getState(), primarySiteId )
					? await dispatch( requestSite( primarySiteId ) ).catch( () => undefined )
					: undefined );
			const unreachableSiteLink = getUnreachableSiteDashboardLink( site );
			if ( unreachableSiteLink ) {
				bumpStat( 'landing-page', 'unreachable-site' );
				bumpStat( 'dashboard-redirect', 'landing-page' );
				return unreachableSiteLink;
			}

			bumpStat( 'landing-page', 'wp-admin' );
			return getSiteAdminUrl( getState(), primarySiteId );
		}
		bumpStat( 'landing-page', 'customer-home' );
		return `/home/${ primarySiteSlug }`;
	}

	bumpStat( 'landing-page', 'stats' );
	return `/stats/day/${ primarySiteSlug }`;
}

// Absolute wp-admin URLs can't go through the in-app router.
/**
 * @param {{ dispatch: Function, getState: Function }} store
 * @param {( destination: string ) => void} [navigate]
 */
export async function goToLandingPage( store, navigate = pageRouter ) {
	const destination = await getLoggedInLandingPage( store );

	if ( destination.startsWith( '/' ) ) {
		navigate( destination );
	} else {
		browserLocation.assign( destination );
	}
}

// Thunk form, for connected components and anything holding a `dispatch`.
export const navigateToLandingPage = () => ( dispatch, getState ) =>
	goToLandingPage( { dispatch, getState } );
