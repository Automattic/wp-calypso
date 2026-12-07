const path = require( 'path' );
const { pathToFileURL } = require( 'url' );
const assets = require( '../../app/lib/assets' );
const { isTrustedUrl, policies } = require( '../../app/lib/trusted-sender/is-trusted-url' );

const appPageUrl = ( page ) => pathToFileURL( assets.getPath( page ) ).href;

// Every page in the main view runs the preload script, so the main process checks who sent each
// IPC message before acting on it (DOTAPP-31).
describe( 'isTrustedUrl', () => {
	it.each( [
		'https://wordpress.com/sites',
		'https://WordPress.com/sites',
		'https://my.wordpress.com/',
	] )( 'trusts Calypso and the Dashboard: %o', ( url ) => {
		expect( isTrustedUrl( url, policies.WORDPRESS_COM ) ).toBe( true );
	} );

	it.each( [
		'https://example.wordpress.com/wp-admin/',
		'https://example.files.wordpress.com/2026/12/image.html',
		'https://example.com/',
		'https://wordpress.com.example.com/',
		'https://evilwordpress.com/',
		'https://wordpress.com@example.com/',
		'https://wordpress.com:8443/',
		'http://wordpress.com/',
		'https://example.com/https://wordpress.com/',
		'data:text/html,<p>wordpress.com</p>',
		'about:blank',
		'',
		'not a url',
	] )( 'does not trust other pages: %o', ( url ) => {
		expect( isTrustedUrl( url, policies.WORDPRESS_COM ) ).toBe( false );
	} );

	it( 'trusts nothing without a policy', () => {
		expect( isTrustedUrl( 'https://wordpress.com/' ) ).toBe( false );
		expect( isTrustedUrl( appPageUrl( 'index.html' ) ) ).toBe( false );
	} );

	it( 'trusts listed app pages with a hash or query', () => {
		expect( isTrustedUrl( `${ appPageUrl( 'index.html' ) }#top`, policies.TITLE_BAR ) ).toBe(
			true
		);
		expect( isTrustedUrl( `${ appPageUrl( 'index.html' ) }?a=1`, policies.TITLE_BAR ) ).toBe(
			true
		);
	} );

	it( 'does not trust local files outside the app with the same name', () => {
		const url = pathToFileURL( path.join( path.sep, 'tmp', 'index.html' ) ).href;
		expect( isTrustedUrl( url, policies.TITLE_BAR ) ).toBe( false );
	} );

	describe( 'with a custom base URL', () => {
		const baseUrl = process.env.WP_DESKTOP_BASE_URL;

		beforeEach( () => {
			process.env.WP_DESKTOP_BASE_URL = 'http://calypso.localhost:3000';
		} );

		afterEach( () => {
			if ( baseUrl === undefined ) {
				delete process.env.WP_DESKTOP_BASE_URL;
			} else {
				process.env.WP_DESKTOP_BASE_URL = baseUrl;
			}
		} );

		it( 'trusts the base URL origin', () => {
			expect( isTrustedUrl( 'http://calypso.localhost:3000/sites', policies.WORDPRESS_COM ) ).toBe(
				true
			);
			expect( isTrustedUrl( 'http://calypso.localhost:3001/sites', policies.WORDPRESS_COM ) ).toBe(
				false
			);
		} );
	} );
} );

describe( 'policies', () => {
	const senders = {
		calypso: 'https://wordpress.com/sites',
		dashboard: 'https://my.wordpress.com/sites',
		userSite: 'https://example.wordpress.com/',
		thirdParty: 'https://example.com/',
		titleBar: appPageUrl( 'index.html' ),
		about: appPageUrl( 'about.html' ),
		preferences: appPageUrl( 'preferences.html' ),
		magicLink: appPageUrl( 'magic-links-unsupported.html' ),
		networkFailed: appPageUrl( 'network-failed.html' ),
	};

	it.each( [
		[ 'WORDPRESS_COM', [ 'calypso', 'dashboard' ] ],
		[ 'APP_CONFIG', [ 'calypso', 'dashboard', 'titleBar', 'about', 'magicLink' ] ],
		[ 'TITLE_BAR', [ 'titleBar' ] ],
		[ 'ABOUT', [ 'about' ] ],
		[ 'PREFERENCES', [ 'preferences' ] ],
		[ 'MAGIC_LINK', [ 'magicLink' ] ],
	] )( '%s trusts only %o', ( policy, trusted ) => {
		const actual = Object.keys( senders ).filter( ( sender ) =>
			isTrustedUrl( senders[ sender ], policies[ policy ] )
		);
		expect( actual ).toEqual( trusted );
	} );
} );
