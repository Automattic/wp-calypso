/**
 * @vitest-environment jsdom
 */
import { vi } from 'vitest';
import { consumeThemeActivationToken, getThemeActivationToken } from '../theme-activation-token';

describe( 'theme activation token', () => {
	beforeEach( () => {
		window.sessionStorage.clear();
	} );

	it( 'returns the same token for the same theme and site', () => {
		const token = getThemeActivationToken( 'twentytwentyfour', 1 );

		expect( token ).toMatch( /^[0-9a-f]{32}$/ );
		expect( getThemeActivationToken( 'twentytwentyfour', 1 ) ).toBe( token );
	} );

	it( 'returns different tokens for different themes and sites', () => {
		const token = getThemeActivationToken( 'twentytwentyfour', 1 );

		expect( getThemeActivationToken( 'twentytwentyfive', 1 ) ).not.toBe( token );
		expect( getThemeActivationToken( 'twentytwentyfour', 2 ) ).not.toBe( token );
	} );

	it( 'accepts the issued token once', () => {
		const token = getThemeActivationToken( 'twentytwentyfour', 1 );

		expect( consumeThemeActivationToken( token, 'twentytwentyfour', 1 ) ).toBe( true );
		expect( consumeThemeActivationToken( token, 'twentytwentyfour', 1 ) ).toBe( false );
	} );

	it( 'rejects a value that was not issued in this tab', () => {
		expect( consumeThemeActivationToken( 'true', 'twentytwentyfour', 1 ) ).toBe( false );
		expect( consumeThemeActivationToken( true, 'twentytwentyfour', 1 ) ).toBe( false );
		expect( consumeThemeActivationToken( '', 'twentytwentyfour', 1 ) ).toBe( false );
		expect( consumeThemeActivationToken( undefined, 'twentytwentyfour', 1 ) ).toBe( false );
	} );

	it( 'rejects a token issued for another theme or site, and keeps it', () => {
		const token = getThemeActivationToken( 'twentytwentyfour', 1 );

		expect( consumeThemeActivationToken( token, 'twentytwentyfive', 1 ) ).toBe( false );
		expect( consumeThemeActivationToken( token, 'twentytwentyfour', 2 ) ).toBe( false );
		expect( consumeThemeActivationToken( token, 'twentytwentyfour', 1 ) ).toBe( true );
	} );

	it( 'returns no token when sessionStorage is unavailable', () => {
		const getItem = vi.spyOn( Storage.prototype, 'getItem' ).mockImplementation( () => {
			throw new Error( 'blocked' );
		} );

		expect( getThemeActivationToken( 'twentytwentyfour', 1 ) ).toBeUndefined();

		getItem.mockRestore();
	} );
} );
