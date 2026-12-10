const { isDesktopStartLoginUrl } = require( '../../app/lib/login' );

describe( 'isDesktopStartLoginUrl', () => {
	const baseURL = 'https://wordpress.com/';

	it.each( [
		'https://wordpress.com/desktop-start-login',
		'https://wordpress.com/desktop-start-login?state=0123456789abcdef',
	] )( 'matches the start link on the app site: %o', ( url ) => {
		expect( isDesktopStartLoginUrl( url, baseURL ) ).toBe( true );
	} );

	it.each( [
		'https://example.com/desktop-start-login?state=0123456789abcdef',
		'https://example.wordpress.com/desktop-start-login',
		'http://wordpress.com/desktop-start-login',
		'https://wordpress.com/foo/desktop-start-login',
		'https://wordpress.com/log-in?redirect_to=/desktop-start-login',
		'not a url',
	] )( 'does not match other URLs: %o', ( url ) => {
		expect( isDesktopStartLoginUrl( url, baseURL ) ).toBe( false );
	} );

	it( 'matches the start link on a custom base URL', () => {
		expect(
			isDesktopStartLoginUrl(
				'http://calypso.localhost:3000/desktop-start-login',
				'http://calypso.localhost:3000/'
			)
		).toBe( true );
	} );
} );
