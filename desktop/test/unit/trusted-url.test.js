const { isTrustedUrl } = require( '../../app/lib/trusted-url' );

describe( 'isTrustedUrl', () => {
	afterEach( () => {
		delete process.env.WP_DESKTOP_BASE_URL;
	} );

	it.each( [
		'https://wordpress.com/',
		'https://wordpress.com/log-in/desktop',
		'https://example.wordpress.com/wp-admin/',
	] )( 'trusts %s', ( url ) => {
		expect( isTrustedUrl( url ) ).toBe( true );
	} );

	it.each( [
		'https://example.com/',
		'https://wordpress.com.example.com/',
		'https://notwordpress.com/',
		'http://wordpress.com/',
		'file:///app/index.html',
		'not a url',
		'',
	] )( 'does not trust %o', ( url ) => {
		expect( isTrustedUrl( url ) ).toBe( false );
	} );

	it( 'trusts the WP_DESKTOP_BASE_URL origin', () => {
		process.env.WP_DESKTOP_BASE_URL = 'http://calypso.localhost:3000';
		expect( isTrustedUrl( 'http://calypso.localhost:3000/read' ) ).toBe( true );
		expect( isTrustedUrl( 'http://calypso.localhost:3001/read' ) ).toBe( false );
	} );

	it( 'ignores a WP_DESKTOP_BASE_URL that is not a URL', () => {
		process.env.WP_DESKTOP_BASE_URL = 'calypso.localhost:3000';
		expect( isTrustedUrl( 'https://wordpress.com/' ) ).toBe( true );
		expect( isTrustedUrl( 'https://example.com/' ) ).toBe( false );
	} );
} );
