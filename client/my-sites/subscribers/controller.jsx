import page from '@automattic/calypso-router';
import { browserLocation } from '@automattic/calypso-url';
import isJetpackCloud from 'calypso/lib/jetpack/is-jetpack-cloud';
import {
	ADD_SUBSCRIBERS_HASH,
	getNewsletterPageUrl,
	hasNewsletterSubscribersPage,
	isSelfHostedJetpackSite,
} from 'calypso/lib/subscribers/get-subscribers-url';
import wpcom from 'calypso/lib/wp';
import { getSelectedSiteId } from 'calypso/state/ui/selectors';
import SubscribersPage from './main';

const CONNECTION_TIMEOUT_MS = 5000;
const CONNECTED_CACHE_MS = 10 * 60 * 1000;

async function isJetpackConnected( siteId ) {
	const cacheKey = `subscribers-redirect-connected-${ siteId }`;

	try {
		const checkedAt = Number( window.sessionStorage.getItem( cacheKey ) );
		if ( Date.now() - checkedAt < CONNECTED_CACHE_MS ) {
			return true;
		}
	} catch {}

	let timeoutId;
	const timeout = new Promise( ( resolve ) => {
		timeoutId = setTimeout( () => resolve( null ), CONNECTION_TIMEOUT_MS );
	} );
	const check = wpcom.req
		.get( { path: `/jetpack-blogs/${ siteId }/test-connection`, apiVersion: '1.1' } )
		.catch( () => null );

	const result = await Promise.race( [ check, timeout ] );
	clearTimeout( timeoutId );

	// Unlike Stats, require connected: true: a live site with Jetpack removed can still return
	// xmlrpc_request_blocked or wpcom_ssl_verification_failed, while Calypso still works.
	if ( ! result?.connected ) {
		return false;
	}

	try {
		window.sessionStorage.setItem( cacheKey, String( Date.now() ) );
	} catch {}

	return true;
}

export function subscribers( context, next ) {
	context.primary = <SubscribersPage subscriberId={ context.params.subscriberId } />;
	next();
}

/**
 * Subscribers moved to the Newsletter page in wp-admin, but links to this route are still in
 * circulation — in notifications sent before the move, in bookmarks, and from the support
 * assistant, which builds its own. Send those on to the page that now owns the screen.
 *
 * This route still renders on Jetpack Cloud, for self-hosted sites below Jetpack 16.1 or with a
 * disconnected or unreachable Jetpack connection, and when nothing in state says where the site's
 * wp-admin lives.
 */
export async function redirectToNewsletter( context, next ) {
	const state = context.store.getState();
	const siteId = getSelectedSiteId( state );

	if ( isJetpackCloud() || ! hasNewsletterSubscribersPage( state, siteId ) ) {
		next();
		return;
	}

	const { subscriberId } = context.params;
	const newsletterUrl = getNewsletterPageUrl( state, siteId, {
		tab: 'subscribers',
		subscriber: /^\d+$/.test( subscriberId ?? '' ) ? Number( subscriberId ) : undefined,
	} );

	if ( ! newsletterUrl ) {
		next();
		return;
	}

	if ( isSelfHostedJetpackSite( state, siteId ) ) {
		const isConnected = await isJetpackConnected( siteId );

		if ( page.current !== context.path ) {
			return;
		}

		if ( ! isConnected ) {
			next();
			return;
		}
	}

	// Links in circulation ask for the Add subscribers modal by fragment, sometimes with a
	// `?method=` suffix this screen appended for itself. The Newsletter page opens its own
	// modal on the bare hash, so carry the intent rather than the exact string.
	const hash = window.location.hash.startsWith( ADD_SUBSCRIBERS_HASH ) ? ADD_SUBSCRIBERS_HASH : '';

	browserLocation.replace( `${ newsletterUrl }${ hash }` );
}
