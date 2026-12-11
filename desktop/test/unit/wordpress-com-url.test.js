const { isWordPressComUrl } = require( '../../app/lib/wordpress-com-url' );

describe( 'isWordPressComUrl', () => {
	afterEach( () => {
		delete process.env.WP_DESKTOP_BASE_URL;
	} );

	it.each( [
		'https://wordpress.com/',
		'https://wordpress.com/log-in/desktop',
		'https://example.wordpress.com/wp-admin/',
	] )( 'trusts %s', ( url ) => {
		expect( isWordPressComUrl( url ) ).toBe( true );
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
		expect( isWordPressComUrl( url ) ).toBe( false );
	} );

	it( 'trusts the WP_DESKTOP_BASE_URL origin', () => {
		process.env.WP_DESKTOP_BASE_URL = 'http://calypso.localhost:3000';
		expect( isWordPressComUrl( 'http://calypso.localhost:3000/read' ) ).toBe( true );
		expect( isWordPressComUrl( 'http://calypso.localhost:3001/read' ) ).toBe( false );
	} );

	it( 'ignores a WP_DESKTOP_BASE_URL that is not a URL', () => {
		process.env.WP_DESKTOP_BASE_URL = 'calypso.localhost:3000';
		expect( isWordPressComUrl( 'https://wordpress.com/' ) ).toBe( true );
		expect( isWordPressComUrl( 'https://example.com/' ) ).toBe( false );
	} );
} );
