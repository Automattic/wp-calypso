/**
 * @vitest-environment jsdom
 */
import shouldSeeCookieBanner, { isMobileAppAuthPath } from '../utils/should-see-cookie-banner';

const appAuthorizeUrl = encodeURIComponent(
	'https://public-api.wordpress.com/oauth2/authorize?client_id=11&redirect_uri=jetpack%3A%2F%2Foauth2-callback'
);

describe( 'shouldSeeCookieBanner', () => {
	afterEach( () => {
		window.history.replaceState( null, '', '/' );
	} );

	test( 'shows the banner on the login page without a redirect', () => {
		window.history.replaceState( null, '', '/log-in' );

		expect( shouldSeeCookieBanner( 'DE' ) ).toBe( true );
	} );

	test( 'hides the banner in the mobile app login webview, read from the current URL', () => {
		window.history.replaceState(
			null,
			'',
			`/log-in?client_id=11&redirect_to=${ appAuthorizeUrl }`
		);

		expect( shouldSeeCookieBanner( 'DE' ) ).toBe( false );
	} );

	test( 'hides the banner on a login subpage with an app redirect', () => {
		window.history.replaceState(
			null,
			'',
			`/log-in/authenticator?client_id=11&redirect_to=${ appAuthorizeUrl }`
		);

		expect( shouldSeeCookieBanner( 'DE' ) ).toBe( false );
	} );

	test( 'hides the banner in the OAuth2 signup flow with an app redirect', () => {
		window.history.replaceState(
			null,
			'',
			`/start/wpcc/oauth2-user?oauth2_client_id=11&oauth2_redirect=${ appAuthorizeUrl }`
		);

		expect( shouldSeeCookieBanner( 'DE' ) ).toBe( false );
	} );

	test( 'shows the banner outside the login and signup routes, read from the current URL', () => {
		window.history.replaceState(
			null,
			'',
			`/themes?client_id=11&redirect_to=${ appAuthorizeUrl }`
		);

		expect( shouldSeeCookieBanner( 'DE' ) ).toBe( true );
	} );

	test( 'hides the banner when the passed redirect_uri targets a mobile app', () => {
		expect(
			shouldSeeCookieBanner( 'DE', undefined, 'wordpress://wpcom-authorize', '/log-in' )
		).toBe( false );
	} );

	test( 'shows the banner when the passed redirect_uri is a web URL', () => {
		expect(
			shouldSeeCookieBanner( 'DE', undefined, 'https://wordpress.com/oauth2-callback', '/log-in' )
		).toBe( true );
	} );

	test( 'shows the banner when the passed app redirect_uri is outside the login and signup routes', () => {
		expect(
			shouldSeeCookieBanner( 'DE', undefined, 'wordpress://wpcom-authorize', '/themes' )
		).toBe( true );
	} );
} );

describe( 'isMobileAppAuthPath', () => {
	test.each( [ '/log-in', '/log-in/fr', '/start/wpcc' ] )( 'matches %s', ( pathname ) => {
		expect( isMobileAppAuthPath( pathname ) ).toBe( true );
	} );

	test.each( [ '/', '/themes', '/log-inx', '/start', '/start/wpccx' ] )(
		'does not match %s',
		( pathname ) => {
			expect( isMobileAppAuthPath( pathname ) ).toBe( false );
		}
	);
} );
