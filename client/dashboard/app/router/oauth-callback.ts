import { createRoute, redirect } from '@tanstack/react-router';
import store from 'store';
import { isRelativeUrl } from '../../utils/url';
import { OAUTH_CALLBACK_PATH } from '../auth/oauth-callback';
import { rootRoute } from './root';

export const oauthCallbackRoute = createRoute( {
	getParentRoute: () => rootRoute,
	path: OAUTH_CALLBACK_PATH,
	staticData: { allowLoggedOut: true },
	component: () => null,
	beforeLoad: () => {
		// The OAuth implicit flow puts the access token in the URL hash.
		// Use window.location directly since TanStack Router does not parse the hash.
		const hash = new URLSearchParams( window.location.hash.substring( 1 ) );
		const params = new URLSearchParams( window.location.search );

		// Validate the OAuth state parameter to prevent login CSRF / session fixation.
		const returnedState = hash.get( 'state' ) || params.get( 'state' );
		const expectedState = sessionStorage.getItem( 'wpcom_oauth_state' );
		sessionStorage.removeItem( 'wpcom_oauth_state' );
		if ( ! returnedState || ! expectedState || returnedState !== expectedState ) {
			throw redirect( { href: '/', replace: true } );
		}

		const accessToken = hash.get( 'access_token' );
		if ( accessToken ) {
			store.set( 'wpcom_token', accessToken );
		}

		const expiresIn = hash.get( 'expires_in' );
		if ( expiresIn ) {
			store.set( 'wpcom_token_expires_in', expiresIn );
		}

		const next = params.get( 'next' ) || '/';

		// Validate that next is a safe same-origin relative path to prevent DOM XSS
		// and open redirect via javascript: URIs or absolute URLs to external domains.
		const safeNext = isRelativeUrl( next ) ? next : '/';
		throw redirect( { href: safeNext, replace: true } );
	},
} );
