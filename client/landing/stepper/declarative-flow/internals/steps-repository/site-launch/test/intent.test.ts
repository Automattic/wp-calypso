/**
 * @vitest-environment jsdom
 */
import { consumeSiteLaunchIntent, rememberSiteLaunchIntent } from '../intent';

describe( 'site launch intent', () => {
	test( 'matches only the remembered site, and only once', () => {
		expect( consumeSiteLaunchIntent( 42 ) ).toBe( false );

		rememberSiteLaunchIntent( 42 );
		expect( consumeSiteLaunchIntent( 7 ) ).toBe( false );
		expect( consumeSiteLaunchIntent( 42 ) ).toBe( false );

		rememberSiteLaunchIntent( 42 );
		expect( consumeSiteLaunchIntent( '42' ) ).toBe( true );
		expect( consumeSiteLaunchIntent( 42 ) ).toBe( false );
	} );
} );
