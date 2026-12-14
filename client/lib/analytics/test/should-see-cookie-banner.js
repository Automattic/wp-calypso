/**
 * @vitest-environment jsdom
 */
import shouldSeeCookieBanner from '../utils/should-see-cookie-banner';

describe( 'shouldSeeCookieBanner', () => {
	afterEach( () => {
		window.history.replaceState( null, '', '/' );
	} );

	test( 'shows the banner on the login page without a redirect', () => {
		window.history.replaceState( null, '', '/log-in' );

		expect( shouldSeeCookieBanner( 'DE' ) ).toBe( true );
	} );

	test( 'hides the banner in the mobile app login webview, read from the current URL', () => {
		const redirectTo = encodeURIComponent(
			'https://public-api.wordpress.com/oauth2/authorize?client_id=11&redirect_uri=jetpack%3A%2F%2Foauth2-callback'
		);
		window.history.replaceState( null, '', `/log-in?client_id=11&redirect_to=${ redirectTo }` );

		expect( shouldSeeCookieBanner( 'DE' ) ).toBe( false );
	} );

	test( 'hides the banner when the passed redirect_uri targets a mobile app', () => {
		expect( shouldSeeCookieBanner( 'DE', undefined, 'wordpress://wpcom-authorize' ) ).toBe( false );
	} );

	test( 'shows the banner when the passed redirect_uri is a web URL', () => {
		expect(
			shouldSeeCookieBanner( 'DE', undefined, 'https://wordpress.com/oauth2-callback' )
		).toBe( true );
	} );
} );
