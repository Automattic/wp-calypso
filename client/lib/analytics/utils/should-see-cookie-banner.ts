import { type TrackingPrefs, isCountryInGdprZone } from '@automattic/calypso-analytics';
import { getQueryArgs } from '@wordpress/url';
import { isE2ETest } from 'calypso/lib/e2e';
import { isWpMobileApp, isWcMobileApp } from 'calypso/lib/mobile-app';
import { getOAuth2RedirectUri, isMobileAppRedirectUri } from 'calypso/lib/oauth2-clients';

const isServer = typeof document === 'undefined';

/**
 * Returns whether a path is one where the mobile apps send people to log in or sign up with
 * WordPress.com: the login pages and the OAuth2 signup flow.
 * @param pathname URL path, e.g. `/log-in`
 * @returns Whether an app redirect_uri on this path means the page is the app's login screen.
 */
export function isMobileAppAuthPath( pathname?: string | null ): boolean {
	return typeof pathname === 'string' && /^\/(log-in|start\/wpcc)(\/|$)/.test( pathname );
}

function isInMobileAppLoginWebview(
	redirectUri?: string | null,
	pathname?: string | null
): boolean {
	if ( redirectUri !== undefined || typeof window === 'undefined' ) {
		return isMobileAppAuthPath( pathname ) && isMobileAppRedirectUri( redirectUri );
	}
	return (
		isMobileAppAuthPath( window.location.pathname ) &&
		isMobileAppRedirectUri( getOAuth2RedirectUri( getQueryArgs( window.location.href ) ) )
	);
}

/**
 * Returns a boolean indicating whether a GDPR banner should be shown.
 *
 * Defaults to `false` if the country code is unknown.
 * @param countryCode Country code determined either from cookie or from a special header
 * @param trackingPrefs Parsed object based on `sensitive_pixel_options` (v2) cookie structure
 * @param redirectUri OAuth2 redirect_uri from the login query, used to detect the mobile app login
 * webview. The server passes it; in the browser it's read from the current URL when omitted.
 * @param pathname Path of the page, required with `redirectUri`: an app redirect_uri only hides the
 * banner on the login and OAuth2 signup routes. In the browser, without `redirectUri`, the current
 * URL's path is used instead.
 * @returns Whether the current user could be in the GDPR zone. When the `countryCode` are
 * `undefined`, we return `null` which has a meaning of "result unknown".
 */
export default function shouldSeeCookieBanner(
	countryCode?: string,
	trackingPrefs?: TrackingPrefs,
	redirectUri?: string | null,
	pathname?: string | null
): boolean {
	// the banner is not shown for pages embedded as web view inside the mobile app or during e2e tests
	if (
		isWpMobileApp() ||
		isWcMobileApp() ||
		isInMobileAppLoginWebview( redirectUri, pathname ) ||
		( ! isServer && isE2ETest() )
	) {
		return false;
	}

	// the request for consent has already been answered, we no longer need to ask
	if ( trackingPrefs?.ok ) {
		return false;
	}

	// if we had issues fetching geo cookies (`countryCode`), fail safe and show the banner
	if ( countryCode === undefined ) {
		return true;
	}

	return isCountryInGdprZone( countryCode );
}
