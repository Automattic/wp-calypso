import page from '@automattic/calypso-router';
import { browserLocation } from '@automattic/calypso-url';
import isJetpackCloud from 'calypso/lib/jetpack/is-jetpack-cloud';
import {
	ADD_SUBSCRIBERS_HASH,
	getNewsletterPageUrl,
	hasNewsletterSubscribersPage,
} from 'calypso/lib/subscribers/get-subscribers-url';
import wpcom from 'calypso/lib/wp';
import { isJetpackSite } from 'calypso/state/sites/selectors';
import { getSelectedSiteId } from 'calypso/state/ui/selectors';
import SubscribersPage from './main';

const CONNECTION_TIMEOUT_MS = 5000;
const CONNECTED_CACHE_MS = 10 * 60 * 1000;

const connectedCacheKey = ( siteId ) => `subscribers-redirect-connected-${ siteId }`;

function wasRecentlyConnected( siteId ) {
	try {
		const checkedAt = Number( window.sessionStorage.getItem( connectedCacheKey( siteId ) ) );
		return Date.now() - checkedAt < CONNECTED_CACHE_MS;
	} catch {
		return false;
	}
}

function rememberConnected( siteId ) {
	try {
		window.sessionStorage.setItem( connectedCacheKey( siteId ), String( Date.now() ) );
	} catch {}
}

async function isJetpackConnected( siteId ) {
	if ( wasRecentlyConnected( siteId ) ) {
		return true;
	}

	let timeoutId;
	const timeout = new Promise( ( resolve ) => {
		timeoutId = setTimeout( () => resolve( null ), CONNECTION_TIMEOUT_MS );
	} );
	const check = wpcom.req
		.get( { path: `/jetpack-blogs/${ siteId }/test-connection`, apiVersion: '1.1' } )
		.catch( () => null );

	const result = await Promise.race( [ check, timeout ] );
	clearTimeout( timeoutId );

	const isConnected = Boolean( result?.connected );

	if ( isConnected ) {
		rememberConnected( siteId );
	}

	return isConnected;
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

	if ( isJetpackSite( state, siteId, { treatAtomicAsJetpackSite: false } ) ) {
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
