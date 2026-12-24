import { browserLocation } from '@automattic/calypso-url';
import { getCurrentUserEmail, isUserLoggedIn } from 'calypso/state/current-user/selectors';
import { isConfirmSubscriptionRedirect, isDifferentEmail } from './confirm-subscription';

/**
 * For this context, we consider external URLs that are NOT:
 * - Relative paths (`/test`)
 * - Absolute URLs on https://wordpress.com/*
 * @param {string} url URL to check
 * @returns {boolean}
 */
function isExternalUrl( url ) {
	if ( url.startsWith( '/' ) ) {
		return false;
	}

	try {
		const urlObject = new URL( url );
		const allowedHostname = [
			'wordpress.com',
			'subscribe.wordpress.com',
			'agencies.automattic.com',
		];

		if ( allowedHostname.includes( urlObject.hostname ) && urlObject.protocol === 'https:' ) {
			return false;
		}
	} catch {
		return true;
	}

	return true;
}

/**
 * For internal urls check when parsed the origin
 * @param {string} url URL to check
 * @returns {boolean}
 */
function isUnsafeInternalUrl( url ) {
	if ( ! url.startsWith( '/' ) ) {
		return false;
	}

	try {
		return new URL( url, window.location.origin ).origin !== window.location.origin;
	} catch ( e ) {
		return true;
	}
}

export default function redirectLoggedIn( context, next, { allowSubscriptionAccountSwitch } = {} ) {
	const state = context.store.getState();
	const userLoggedIn = isUserLoggedIn( state );

	if ( userLoggedIn ) {
		const params = context.querystring ? context.query : context.state || context.query;

		if (
			allowSubscriptionAccountSwitch &&
			isConfirmSubscriptionRedirect( params?.redirect_to ) &&
			isDifferentEmail( getCurrentUserEmail( state ), params.email )
		) {
			next();
			return;
		}

		// force full page reload to avoid SSR hydration issues.
		// Redirect parameters should have higher priority.
		let url = context?.query?.redirect_to;
		// Bare root, with or without a query or hash, means "my dashboard".
		const isBareRoot = url === '/' || url?.startsWith( '/?' ) || url?.startsWith( '/#' );
		if ( ! url || isBareRoot || isUnsafeInternalUrl( url ) || isExternalUrl( url ) ) {
			url = '/home';
		}
		browserLocation.assign( url );
		return;
	}

	next();
}
