import { isMcpOAuthRedirect } from '../utils/is-mcp-oauth-redirect';

const authorize =
	'https://public-api.wordpress.com/oauth2-1/authorize?state=example&from-calypso=1';

describe( 'isMcpOAuthRedirect', () => {
	it.each( [
		authorize,
		'https://public-api.wordpress.com/oauth2-1/authenticate/',
		encodeURIComponent( authorize ),
	] )( 'recognizes %s', ( redirectTo ) => {
		expect( isMcpOAuthRedirect( redirectTo ) ).toBe( true );
	} );

	it.each( [
		undefined,
		null,
		'',
		'not a URL',
		'%invalid',
		'/oauth2-1/authorize',
		'https://public-api.wordpress.com.evil.com/oauth2-1/authorize',
		'https://public-api.wordpress.com@evil.com/oauth2-1/authorize',
		'https://wordpress.com/oauth2-1/authorize',
		'https://public-api.wordpress.com/oauth2/authorize',
		'https://public-api.wordpress.com/oauth2-1/token',
	] )( 'rejects %s', ( redirectTo ) => {
		expect( isMcpOAuthRedirect( redirectTo ) ).toBe( false );
	} );
} );
