import { optionalConfig } from '@automattic/calypso-config';
import setTrackingPrefs, { getTrackingPrefsCookieDomain } from '../set-tracking-prefs';

vi.mock( '@automattic/calypso-config', () => ( { optionalConfig: vi.fn() } ) );

vi.mock( '../get-tracking-prefs', () => ( {
	TRACKING_PREFS_COOKIE_V2: 'sensitive_pixel_options',
	default: () => ( {
		ok: false,
		buckets: { essential: true, analytics: false, advertising: false },
	} ),
} ) );

const mockedOptionalConfig = vi.mocked( optionalConfig );

describe( 'setTrackingPrefs', () => {
	let cookieWrites: string[];

	const setUp = ( { configHostname, pageHostname }: Record< string, string | false > ) => {
		mockedOptionalConfig.mockReturnValue( configHostname );
		cookieWrites = [];
		vi.stubGlobal( 'window', { location: { hostname: pageHostname } } );
		vi.stubGlobal( 'document', {
			set cookie( value: string ) {
				cookieWrites.push( value );
			},
		} );
	};

	afterEach( () => {
		vi.unstubAllGlobals();
		mockedOptionalConfig.mockReset();
	} );

	describe( 'getTrackingPrefsCookieDomain', () => {
		it.each( [
			[ 'wordpress.com', 'wordpress.com', 'wordpress.com' ],
			[ 'my.wordpress.com', 'my.wordpress.com', 'wordpress.com' ],
			[ 'wpcalypso.wordpress.com', 'wpcalypso.wordpress.com', 'wordpress.com' ],
			[ 'agencies.automattic.com', 'agencies.automattic.com', 'automattic.com' ],
			[ 'cloud.jetpack.com', 'cloud.jetpack.com', 'jetpack.com' ],
		] )( 'returns the root domain of %s on %s', ( configHostname, pageHostname, expected ) => {
			setUp( { configHostname, pageHostname } );
			expect( getTrackingPrefsCookieDomain() ).toBe( expected );
		} );

		it( 'returns undefined when no hostname is configured', () => {
			setUp( { configHostname: false, pageHostname: 'wordpress.com' } );
			expect( getTrackingPrefsCookieDomain() ).toBeUndefined();
		} );

		it( 'returns undefined when the page is outside the configured domain', () => {
			setUp( { configHostname: 'wordpress.com', pageHostname: 'abc123.calypso.live' } );
			expect( getTrackingPrefsCookieDomain() ).toBeUndefined();
		} );

		it( 'does not match a host that only ends with the same characters', () => {
			setUp( { configHostname: 'wordpress.com', pageHostname: 'notwordpress.com' } );
			expect( getTrackingPrefsCookieDomain() ).toBeUndefined();
		} );
	} );

	it( 'sets the cookie on the root domain and removes the host-only cookie', () => {
		setUp( { configHostname: 'wordpress.com', pageHostname: 'wordpress.com' } );

		const prefs = setTrackingPrefs( { ok: true, buckets: { advertising: true } } );

		expect( prefs ).toEqual( {
			ok: true,
			buckets: { essential: true, analytics: false, advertising: true },
		} );
		expect( cookieWrites ).toHaveLength( 2 );
		expect( cookieWrites[ 0 ] ).toBe( 'sensitive_pixel_options=; Max-Age=0; Path=/' );
		expect( cookieWrites[ 1 ] ).toContain( 'Domain=wordpress.com' );
		expect( cookieWrites[ 1 ] ).toContain(
			`sensitive_pixel_options=${ encodeURIComponent( JSON.stringify( prefs ) ) }`
		);
	} );

	it( 'sets a host-only cookie when there is no shared domain', () => {
		setUp( { configHostname: 'wordpress.com', pageHostname: 'abc123.calypso.live' } );

		setTrackingPrefs( { ok: true } );

		expect( cookieWrites ).toHaveLength( 1 );
		expect( cookieWrites[ 0 ] ).not.toContain( 'Domain=' );
	} );
} );
