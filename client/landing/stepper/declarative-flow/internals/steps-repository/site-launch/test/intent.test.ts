/**
 * @vitest-environment jsdom
 */
import { consumeSiteLaunchIntent, createSiteLaunchIntent } from '../intent';

describe( 'site launch intent', () => {
	test( 'matches only the stored site and token, and only once', () => {
		const token = createSiteLaunchIntent( 42 );
		expect( consumeSiteLaunchIntent( 42, null ) ).toBe( false );
		expect( consumeSiteLaunchIntent( 42, token ) ).toBe( false );

		const second = createSiteLaunchIntent( 42 );
		expect( consumeSiteLaunchIntent( 7, second ) ).toBe( false );

		const third = createSiteLaunchIntent( 42 );
		expect( consumeSiteLaunchIntent( 42, 'guess' ) ).toBe( false );

		const fourth = createSiteLaunchIntent( 42 );
		expect( consumeSiteLaunchIntent( '42', fourth ) ).toBe( true );
		expect( consumeSiteLaunchIntent( 42, fourth ) ).toBe( false );
		expect( third ).not.toBe( fourth );
	} );
} );
