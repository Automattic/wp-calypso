import { redactTokens } from '../../app/lib/logger/redact';

describe( 'redactTokens', () => {
	it( 'removes OAuth tokens from logged URLs and keeps the rest', () => {
		expect(
			redactTokens(
				"Failed to load URL 'https://wordpress.com/log-in/desktop/finalize#access_token=a%21b&expires_in=1209600&token_type=bearer'"
			)
		).toBe(
			"Failed to load URL 'https://wordpress.com/log-in/desktop/finalize#access_token=[redacted]&expires_in=1209600&token_type=bearer'"
		);
		expect( redactTokens( 'next=%2Fcallback%3Fid_token%3Dxyz' ) ).toBe(
			'next=%2Fcallback%3Fid_token%3D[redacted]'
		);
	} );
} );
