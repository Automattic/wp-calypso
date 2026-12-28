import { afterEach, describe, expect, test, vi } from 'vitest';
import { TOTPClient } from '../totp-client';

describe( 'TOTPClient', () => {
	afterEach( () => {
		vi.restoreAllMocks();
	} );

	// Test vectors from RFC 6238, appendix B, cut to six digits.
	test.each( [
		[ 59, '287082' ],
		[ 1111111109, '081804' ],
		[ 20000000000, '353130' ],
	] )( 'returns the RFC 6238 code at %i seconds', ( seconds, code ) => {
		vi.spyOn( Date, 'now' ).mockReturnValue( seconds * 1000 );

		expect( new TOTPClient( 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ' ).getToken() ).toBe( code );
	} );

	test( 'rejects a secret that is not base32', () => {
		expect( () => new TOTPClient( 'not base32!' ).getToken() ).toThrow( 'Invalid base32' );
	} );
} );
