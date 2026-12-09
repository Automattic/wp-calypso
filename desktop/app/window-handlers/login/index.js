const { shell } = require( 'electron' );
const config = require( '../../lib/config' );
const log = require( '../../lib/logger' )( 'desktop:authentication' );
const { isDesktopStartLoginUrl, isNonDesktopLoginUrl } = require( '../../lib/login' );
const { startLoginAttempt } = require( '../../lib/login-state' );

module.exports = function ( { view } ) {
	if ( ! config.oauthLoginEnabled ) {
		return;
	}

	view.webContents.on( 'will-navigate', function ( event, url ) {
		// The button in the desktop login page links to /desktop-start-login.
		// We intercept those links here, and start the oauth authentication flow.
		if ( isDesktopStartLoginUrl( url, config.baseURL() ) ) {
			event.preventDefault();
			startAuthentication( view, url );
			return;
		}

		// Intercept attempts to load the normal login page,
		// and instead open the desktop login page.
		if ( isNonDesktopLoginUrl( url ) ) {
			void view.webContents.loadURL( config.loginURL() );
		}
	} );
};

function startAuthentication( view, startUrl ) {
	let state;
	try {
		state = new URL( startUrl ).searchParams.get( 'state' );
	} catch {
		state = null;
	}

	// The login page creates the `state` and keeps a copy, so that both the app and the
	// page can check that a returned token belongs to a login started here.
	if ( ! startLoginAttempt( state ) ) {
		// A login page loaded before the site added a `state` to its start link. Reload it,
		// so that the next click works.
		log.info( 'Not starting the login: the start URL has no valid state' );
		void view.webContents.loadURL( config.loginURL() );
		return;
	}

	const url = new URL( 'https://public-api.wordpress.com/oauth2/authorize' );
	url.searchParams.set( 'response_type', 'token' );
	url.searchParams.set( 'client_id', '41936' );
	url.searchParams.set( 'redirect_uri', `${ config.protocol }://token` );
	url.searchParams.set( 'scope', 'global' );
	url.searchParams.set( 'state', state );

	log.info( `Opening URL in external browser: '${ url.toString() }'` );
	void shell.openExternal( url.toString() );
}
