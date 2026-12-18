import cookie from 'cookie';
import { urlToSlug } from 'calypso/lib/url';
import { JETPACK_CONNECT_TTL_SECONDS } from 'calypso/state/jetpack-connect/constants';

export const SESSION_STORAGE_SELECTED_PLAN = 'jetpack_connect_selected_plan';
export const SESSION_STORAGE_SOURCE = 'jetpack_connect_source';
export const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * Utilities for storing jetpack connect state that needs to persist across
 * logins and redirects. Session Storage work well for this, since redux
 * state is not guaranteed to be persisted in these scenarios.
 * @param planSlug A plan/product unique identifier
 */
export const storePlan = ( planSlug ) => {
	window.sessionStorage.setItem( SESSION_STORAGE_SELECTED_PLAN, planSlug );
};

export const clearPlan = () => {
	window.sessionStorage.removeItem( SESSION_STORAGE_SELECTED_PLAN );
};

export const retrievePlan = () => {
	return window.sessionStorage.getItem( SESSION_STORAGE_SELECTED_PLAN );
};

export const persistSession = ( url ) => {
	const options = {
		maxAge: JETPACK_CONNECT_TTL_SECONDS,
		path: '/',
	};
	document.cookie = cookie.serialize( 'jetpack_connect_session_url', urlToSlug( url ), options );
};

export const isCalypsoStartedConnection = ( siteSlug ) => {
	const cookies = cookie.parse( document.cookie );
	return cookies.jetpack_connect_session_url === urlToSlug( siteSlug );
};

const AUTH_APPROVAL_TTL_SECONDS = 10 * 60;

const isSecureOrigin = () => window.location.protocol === 'https:';

// Browsers refuse a `__Host-` cookie that sets a Domain, so no other *.wordpress.com host
// can plant an approval for Calypso. The prefix also requires Secure, so plain-http dev
// servers (http://calypso.localhost) use the unprefixed name.
const getAuthApprovalCookieName = () =>
	isSecureOrigin() ? '__Host-jetpack_connect_auth_approved' : 'jetpack_connect_auth_approved';

// Client IDs are digits and WordPress.com usernames have no colon, so the value is unambiguous.
const getAuthApprovalValue = ( clientId, state, username ) =>
	`${ clientId }:${ state }:${ username }`;

const AUTH_APPROVAL_CONFIRMED_SUFFIX = ':confirmed';

// Lax rather than Strict: this cookie is only read by Calypso's own JavaScript, and
// some browsers hide Strict cookies from `document.cookie` on a page reached by a
// cross-site redirect, which is how the remote site sends the user back.
const getAuthApprovalCookieOptions = ( maxAge ) => ( {
	maxAge,
	path: '/',
	sameSite: 'lax',
	secure: isSecureOrigin(),
} );

/**
 * Records that the user approved connecting the local user `state` of site `clientId`
 * to the WordPress.com account `username`, so the authorize page can continue without
 * asking again when the user returns to it, e.g. after signup or re-issuing an expired secret.
 *
 * `accountConfirmed` records that the user also confirmed this is their WordPress.com
 * account, so the later authorize request can send `account_confirmed`.
 *
 * Only call this from a user action in Calypso, never from URL values: anything a
 * link can set must not skip the Approve screen.
 * @param {number} clientId The remote site's WordPress.com blog ID.
 * @param {string} state    The remote site's local user ID, from the authorize URL.
 * @param {string} username The WordPress.com username that approved.
 * @param {boolean} [accountConfirmed] Whether the user confirmed the WordPress.com account.
 */
export const persistAuthApproval = ( clientId, state, username, accountConfirmed = false ) => {
	if ( ! clientId || ! state || ! username ) {
		return;
	}
	document.cookie = cookie.serialize(
		getAuthApprovalCookieName(),
		getAuthApprovalValue( clientId, state, username ) +
			( accountConfirmed ? AUTH_APPROVAL_CONFIRMED_SUFFIX : '' ),
		getAuthApprovalCookieOptions( AUTH_APPROVAL_TTL_SECONDS )
	);
};

/**
 * The approval the current WordPress.com user recorded for this site and local user, if any.
 * @param {number} clientId The remote site's WordPress.com blog ID.
 * @param {string} state    The remote site's local user ID, from the authorize URL.
 * @param {string} username The current WordPress.com username.
 * @returns {?{accountConfirmed: boolean}} The approval, or null if none matches.
 */
export const getPersistedAuthApproval = ( clientId, state, username ) => {
	if ( ! clientId || ! state || ! username ) {
		return null;
	}
	const value = cookie.parse( document.cookie )[ getAuthApprovalCookieName() ];
	const expected = getAuthApprovalValue( clientId, state, username );
	if ( value === expected ) {
		return { accountConfirmed: false };
	}
	if ( value === expected + AUTH_APPROVAL_CONFIRMED_SUFFIX ) {
		return { accountConfirmed: true };
	}
	return null;
};

/**
 * Whether the current WordPress.com user already approved connecting this site and local user.
 * @param {number} clientId The remote site's WordPress.com blog ID.
 * @param {string} state    The remote site's local user ID, from the authorize URL.
 * @param {string} username The current WordPress.com username.
 * @returns {boolean} True if a matching approval was recorded.
 */
export const isAuthApprovalPersisted = ( clientId, state, username ) =>
	null !== getPersistedAuthApproval( clientId, state, username );

/**
 * Removes the approval recorded by `persistAuthApproval()`, once it has been used.
 */
export const clearAuthApproval = () => {
	document.cookie = cookie.serialize(
		getAuthApprovalCookieName(),
		'',
		getAuthApprovalCookieOptions( 0 )
	);
};

export const persistMobileRedirect = ( url ) => {
	const options = { path: '/' };
	document.cookie = cookie.serialize( 'jetpack_connect_mobile_redirect', url, options );
};

export const retrieveMobileRedirect = () => {
	const cookies = cookie.parse( document.cookie );
	return cookies.jetpack_connect_mobile_redirect;
};

export const storeSource = ( source ) => {
	window.sessionStorage.setItem( SESSION_STORAGE_SOURCE, source );
};

export const clearSource = () => {
	window.sessionStorage.removeItem( SESSION_STORAGE_SOURCE );
};

export const retrieveSource = () => {
	return window.sessionStorage.getItem( SESSION_STORAGE_SOURCE );
};
