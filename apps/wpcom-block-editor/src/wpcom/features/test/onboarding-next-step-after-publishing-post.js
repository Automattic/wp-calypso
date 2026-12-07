import { getSiteOrigin } from '../onboarding-next-step-after-publishing-post';

const STORAGE_KEY = 'site-origin';

function setOriginQueryArg( origin ) {
	const search = origin === undefined ? '' : `?origin=${ encodeURIComponent( origin ) }`;
	window.history.replaceState( {}, '', `/wp-admin/post-new.php${ search }#publish-first-post` );
}

describe( 'getSiteOrigin', () => {
	beforeEach( () => {
		window.sessionStorage.clear();
		setOriginQueryArg( undefined );
	} );

	test.each( [ 'https://wordpress.com', 'https://wpcalypso.wordpress.com' ] )(
		'uses and stores the allowed origin %s',
		( origin ) => {
			setOriginQueryArg( origin );

			expect( getSiteOrigin() ).toBe( origin );
			expect( window.sessionStorage.getItem( STORAGE_KEY ) ).toBe( origin );
		}
	);

	test( 'ignores and clears a stored origin that is not allowed', () => {
		window.sessionStorage.setItem( STORAGE_KEY, 'https://evil.example' );

		expect( getSiteOrigin() ).toBe( 'https://wordpress.com' );
		expect( window.sessionStorage.getItem( STORAGE_KEY ) ).toBeNull();
	} );

	test( 'keeps a stored allowed origin when the query arg is not allowed', () => {
		window.sessionStorage.setItem( STORAGE_KEY, 'https://wpcalypso.wordpress.com' );
		setOriginQueryArg( 'https://evil.example' );

		expect( getSiteOrigin() ).toBe( 'https://wpcalypso.wordpress.com' );
	} );
} );
