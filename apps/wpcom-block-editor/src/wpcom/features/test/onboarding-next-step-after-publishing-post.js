import { getSiteOrigin } from '../onboarding-next-step-after-publishing-post';

const STORAGE_KEY = 'site-origin';
const UNSAFE_ORIGINS = [
	'javascript:alert(document.domain)//',
	'//evil.example',
	'https://evil.example',
];

function setOriginQueryArg( origin ) {
	const search = origin === undefined ? '' : `?origin=${ encodeURIComponent( origin ) }`;
	window.history.replaceState( {}, '', `/wp-admin/post-new.php${ search }#publish-first-post` );
}

describe( 'getSiteOrigin', () => {
	beforeEach( () => {
		window.sessionStorage.clear();
		setOriginQueryArg( undefined );
	} );

	test( 'defaults to wordpress.com', () => {
		expect( getSiteOrigin() ).toBe( 'https://wordpress.com' );
	} );

	test.each( [ 'https://wordpress.com', 'https://wpcalypso.wordpress.com' ] )(
		'uses and stores the allowed origin %s',
		( origin ) => {
			setOriginQueryArg( origin );

			expect( getSiteOrigin() ).toBe( origin );
			expect( window.sessionStorage.getItem( STORAGE_KEY ) ).toBe( origin );
		}
	);

	test( 'reuses an allowed origin from session storage', () => {
		window.sessionStorage.setItem( STORAGE_KEY, 'https://wpcalypso.wordpress.com' );

		expect( getSiteOrigin() ).toBe( 'https://wpcalypso.wordpress.com' );
	} );

	test.each( UNSAFE_ORIGINS )( 'ignores the origin query arg %s', ( origin ) => {
		setOriginQueryArg( origin );

		expect( getSiteOrigin() ).toBe( 'https://wordpress.com' );
		expect( window.sessionStorage.getItem( STORAGE_KEY ) ).toBeNull();
	} );

	test.each( UNSAFE_ORIGINS )( 'ignores and clears %s from session storage', ( origin ) => {
		window.sessionStorage.setItem( STORAGE_KEY, origin );

		expect( getSiteOrigin() ).toBe( 'https://wordpress.com' );
		expect( window.sessionStorage.getItem( STORAGE_KEY ) ).toBeNull();
	} );

	test( 'keeps a stored allowed origin when the query arg is unsafe', () => {
		window.sessionStorage.setItem( STORAGE_KEY, 'https://wpcalypso.wordpress.com' );
		setOriginQueryArg( 'https://evil.example' );

		expect( getSiteOrigin() ).toBe( 'https://wpcalypso.wordpress.com' );
	} );
} );
