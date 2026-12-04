/**
 * @vitest-environment jsdom
 */
import { isClaudeConnectorAuthorizeUrl } from '../claude-connector';

describe( 'isClaudeConnectorAuthorizeUrl', () => {
	test.each( [
		[
			'accepts /oauth2-1/authorize with idp_hint=claude',
			'https://public-api.wordpress.com/oauth2-1/authorize?client_id=123&idp_hint=claude&response_type=code',
		],
		[
			'accepts /oauth2-1/authorize/ with trailing slash and idp_hint=claude',
			'https://public-api.wordpress.com/oauth2-1/authorize/?idp_hint=claude',
		],
	] )( '%s', ( _label, url ) => {
		expect( isClaudeConnectorAuthorizeUrl( url ) ).toBe( true );
	} );

	test.each( [
		[
			'rejects lookalike host suffix',
			'https://public-api.wordpress.com.evil.test/oauth2-1/authorize?idp_hint=claude',
		],
		[ 'rejects plain http', 'http://public-api.wordpress.com/oauth2-1/authorize?idp_hint=claude' ],
		[
			'rejects path prefix match /oauth2-1/authorizeX',
			'https://public-api.wordpress.com/oauth2-1/authorizeX?idp_hint=claude',
		],
		[
			'rejects /oauth2-1/authenticate',
			'https://public-api.wordpress.com/oauth2-1/authenticate?idp_hint=claude',
		],
		[
			'rejects idp_hint=claude2',
			'https://public-api.wordpress.com/oauth2-1/authorize?idp_hint=claude2',
		],
		[
			'rejects wrong case idp_hint=Claude',
			'https://public-api.wordpress.com/oauth2-1/authorize?idp_hint=Claude',
		],
		[
			'rejects duplicate idp_hint params',
			'https://public-api.wordpress.com/oauth2-1/authorize?idp_hint=claude&idp_hint=google',
		],
		[
			'rejects repeated idp_hint=claude params',
			'https://public-api.wordpress.com/oauth2-1/authorize?idp_hint=claude&idp_hint=claude',
		],
		[
			'rejects authorize URL embedded in another URL query',
			'https://evil.test/start?next=https%3A%2F%2Fpublic-api.wordpress.com%2Foauth2-1%2Fauthorize%3Fidp_hint%3Dclaude',
		],
		[ 'rejects relative URL', '/oauth2-1/authorize?idp_hint=claude' ],
		[
			'rejects URL with userinfo',
			'https://user@public-api.wordpress.com/oauth2-1/authorize?idp_hint=claude',
		],
		[
			'rejects non-default port',
			'https://public-api.wordpress.com:8443/oauth2-1/authorize?idp_hint=claude',
		],
		[ 'rejects empty string', '' ],
		[ 'rejects null', null ],
		[ 'rejects undefined', undefined ],
	] )( '%s', ( _label, url ) => {
		expect( isClaudeConnectorAuthorizeUrl( url ) ).toBe( false );
	} );
} );
