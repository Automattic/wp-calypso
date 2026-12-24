/**
 * @vitest-environment jsdom
 */
import config from '@automattic/calypso-config';
import { browserLocation } from '@automattic/calypso-url';
import { vi } from 'vitest';
import {
	CLAUDE_CONNECTOR_REDIRECT_KEY,
	getClaudeConnectorFallbackRedirect,
	isClaudeConnectorAuthorizeUrl,
	resetClaudeConnectorAutoStart,
	startClaudeConnectorAutoStart,
} from '../claude-connector';

describe( 'isClaudeConnectorAuthorizeUrl', () => {
	test.each( [
		[
			'accepts /oauth2-1/authorize with idp_hint=claude',
			'https://public-api.wordpress.com/oauth2-1/authorize?redirect_uri=https%3A%2F%2Fclaude.ai%2Fapi%2Fmcp%2Fauth_callback&client_id=123&idp_hint=claude&response_type=code',
		],
		[
			'accepts /oauth2-1/authorize/ with trailing slash and idp_hint=claude',
			'https://public-api.wordpress.com/oauth2-1/authorize/?redirect_uri=https%3A%2F%2Fclaude.ai%2Fapi%2Fmcp%2Fauth_callback&idp_hint=claude',
		],
		[
			'accepts server-shaped authorize URL with PKCE, percent-encoded params, and from-calypso=1',
			'https://public-api.wordpress.com/oauth2-1/authorize?client_id=12345&redirect_uri=https%3A%2F%2Fclaude.ai%2Fapi%2Fmcp%2Fauth_callback&response_type=code&scope=openid+email&state=abc%2Bdef%3D&code_challenge=E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM&code_challenge_method=S256&idp_hint=claude&from-calypso=1',
		],
	] )( '%s', ( _label, url ) => {
		expect( isClaudeConnectorAuthorizeUrl( url ) ).toBe( true );
	} );

	test.each( [
		[
			'rejects lookalike host suffix',
			'https://public-api.wordpress.com.evil.test/oauth2-1/authorize?redirect_uri=https%3A%2F%2Fclaude.ai%2Fapi%2Fmcp%2Fauth_callback&idp_hint=claude',
		],
		[
			'rejects plain http',
			'http://public-api.wordpress.com/oauth2-1/authorize?redirect_uri=https%3A%2F%2Fclaude.ai%2Fapi%2Fmcp%2Fauth_callback&idp_hint=claude',
		],
		[
			'rejects path prefix match /oauth2-1/authorizeX',
			'https://public-api.wordpress.com/oauth2-1/authorizeX?redirect_uri=https%3A%2F%2Fclaude.ai%2Fapi%2Fmcp%2Fauth_callback&idp_hint=claude',
		],
		[
			'rejects /oauth2-1/authenticate',
			'https://public-api.wordpress.com/oauth2-1/authenticate?idp_hint=claude',
		],
		[
			'rejects idp_hint=claude2',
			'https://public-api.wordpress.com/oauth2-1/authorize?redirect_uri=https%3A%2F%2Fclaude.ai%2Fapi%2Fmcp%2Fauth_callback&idp_hint=claude2',
		],
		[
			'rejects wrong case idp_hint=Claude',
			'https://public-api.wordpress.com/oauth2-1/authorize?redirect_uri=https%3A%2F%2Fclaude.ai%2Fapi%2Fmcp%2Fauth_callback&idp_hint=Claude',
		],
		[
			'rejects duplicate idp_hint params',
			'https://public-api.wordpress.com/oauth2-1/authorize?redirect_uri=https%3A%2F%2Fclaude.ai%2Fapi%2Fmcp%2Fauth_callback&idp_hint=claude&idp_hint=google',
		],
		[
			'rejects repeated idp_hint=claude params',
			'https://public-api.wordpress.com/oauth2-1/authorize?redirect_uri=https%3A%2F%2Fclaude.ai%2Fapi%2Fmcp%2Fauth_callback&idp_hint=claude&idp_hint=claude',
		],
		[
			'rejects percent-encoded key %69dp_hint=claude',
			'https://public-api.wordpress.com/oauth2-1/authorize?redirect_uri=https%3A%2F%2Fclaude.ai%2Fapi%2Fmcp%2Fauth_callback&%69dp_hint=claude',
		],
		[
			'rejects dot-mangled key idp.hint=claude',
			'https://public-api.wordpress.com/oauth2-1/authorize?redirect_uri=https%3A%2F%2Fclaude.ai%2Fapi%2Fmcp%2Fauth_callback&idp.hint=claude',
		],
		[
			'rejects plus-mangled key idp+hint=claude',
			'https://public-api.wordpress.com/oauth2-1/authorize?redirect_uri=https%3A%2F%2Fclaude.ai%2Fapi%2Fmcp%2Fauth_callback&idp+hint=claude',
		],
		[
			'rejects space-encoded key idp%20hint=claude',
			'https://public-api.wordpress.com/oauth2-1/authorize?redirect_uri=https%3A%2F%2Fclaude.ai%2Fapi%2Fmcp%2Fauth_callback&idp%20hint=claude',
		],
		[
			'rejects bracket-mangled key idp[hint=claude',
			'https://public-api.wordpress.com/oauth2-1/authorize?redirect_uri=https%3A%2F%2Fclaude.ai%2Fapi%2Fmcp%2Fauth_callback&idp[hint=claude',
		],
		[
			'rejects percent-encoded equals idp_hint%3Dclaude',
			'https://public-api.wordpress.com/oauth2-1/authorize?redirect_uri=https%3A%2F%2Fclaude.ai%2Fapi%2Fmcp%2Fauth_callback&idp_hint%3Dclaude',
		],
		[
			'rejects percent-encoded ampersand a%26idp_hint=claude',
			'https://public-api.wordpress.com/oauth2-1/authorize?redirect_uri=https%3A%2F%2Fclaude.ai%2Fapi%2Fmcp%2Fauth_callback&a%26idp_hint=claude',
		],
		[
			'rejects percent-encoded tab in key idp_h%09int=claude',
			'https://public-api.wordpress.com/oauth2-1/authorize?redirect_uri=https%3A%2F%2Fclaude.ai%2Fapi%2Fmcp%2Fauth_callback&idp_h%09int=claude',
		],
		[
			'rejects trailing idp_hint=claude%01',
			'https://public-api.wordpress.com/oauth2-1/authorize?redirect_uri=https%3A%2F%2Fclaude.ai%2Fapi%2Fmcp%2Fauth_callback&client_id=123&idp_hint=claude%01',
		],
		[
			'rejects trailing raw control char idp_hint=claude\\x01',
			'https://public-api.wordpress.com/oauth2-1/authorize?redirect_uri=https%3A%2F%2Fclaude.ai%2Fapi%2Fmcp%2Fauth_callback&client_id=123&idp_hint=claude\x01',
		],
		[
			'rejects raw control char \\x01 elsewhere in URL',
			'https://public-api.wordpress.com/oauth2-1/authorize?redirect_uri=https%3A%2F%2Fclaude.ai%2Fapi%2Fmcp%2Fauth_callback&client_id=123\x01&idp_hint=claude',
		],
		[
			'rejects raw DEL char \\x7f in URL',
			'https://public-api.wordpress.com/oauth2-1/authorize?redirect_uri=https%3A%2F%2Fclaude.ai%2Fapi%2Fmcp%2Fauth_callback&client_id=123\x7f&idp_hint=claude',
		],
		[
			'rejects raw tab in key',
			'https://public-api.wordpress.com/oauth2-1/authorize?redirect_uri=https%3A%2F%2Fclaude.ai%2Fapi%2Fmcp%2Fauth_callback&idp_h\tint=claude',
		],
		[
			'rejects raw tab elsewhere in URL',
			'https://public-api.wordpress.com/oauth2-1/authorize\t?redirect_uri=https%3A%2F%2Fclaude.ai%2Fapi%2Fmcp%2Fauth_callback&idp_hint=claude',
		],
		[
			'rejects leading raw space',
			' https://public-api.wordpress.com/oauth2-1/authorize?redirect_uri=https%3A%2F%2Fclaude.ai%2Fapi%2Fmcp%2Fauth_callback&idp_hint=claude',
		],
		[
			'rejects raw space in query',
			'https://public-api.wordpress.com/oauth2-1/authorize?redirect_uri=https%3A%2F%2Fclaude.ai%2Fapi%2Fmcp%2Fauth_callback&idp_hint=claude&scope=a b',
		],
		[
			'rejects idp_hint=claude only after hash without query',
			'https://public-api.wordpress.com/oauth2-1/authorize#?redirect_uri=https%3A%2F%2Fclaude.ai%2Fapi%2Fmcp%2Fauth_callback&idp_hint=claude',
		],
		[
			'rejects idp_hint=claude only after hash with prior query',
			'https://public-api.wordpress.com/oauth2-1/authorize?redirect_uri=https%3A%2F%2Fclaude.ai%2Fapi%2Fmcp%2Fauth_callback&client_id=123#&idp_hint=claude',
		],
		[
			'rejects authorize URL embedded in another URL query',
			'https://evil.test/start?next=https%3A%2F%2Fpublic-api.wordpress.com%2Foauth2-1%2Fauthorize%3Fidp_hint%3Dclaude',
		],
		[
			'rejects a request without a redirect_uri',
			'https://public-api.wordpress.com/oauth2-1/authorize?idp_hint=claude',
		],
		[
			"rejects another app's redirect_uri",
			'https://public-api.wordpress.com/oauth2-1/authorize?idp_hint=claude&redirect_uri=https%3A%2F%2Fevil.test%2Fcallback',
		],
		[
			'rejects a lookalike redirect_uri origin',
			'https://public-api.wordpress.com/oauth2-1/authorize?idp_hint=claude&redirect_uri=https%3A%2F%2Fclaude.ai.evil.test%2Fcallback',
		],
		[
			'rejects a second redirect_uri',
			'https://public-api.wordpress.com/oauth2-1/authorize?idp_hint=claude&redirect_uri=https%3A%2F%2Fclaude.ai%2Fapi%2Fmcp%2Fauth_callback&redirect_uri=https%3A%2F%2Fevil.test',
		],
		[
			'rejects a second redirect_uri in a form only PHP reads as one',
			'https://public-api.wordpress.com/oauth2-1/authorize?idp_hint=claude&redirect_uri=https%3A%2F%2Fclaude.ai%2Fapi%2Fmcp%2Fauth_callback&redirect.uri=https%3A%2F%2Fevil.test',
		],
		[
			'rejects a second redirect_uri in array form',
			'https://public-api.wordpress.com/oauth2-1/authorize?idp_hint=claude&redirect_uri=https%3A%2F%2Fclaude.ai%2Fapi%2Fmcp%2Fauth_callback&redirect_uri[]=https%3A%2F%2Fevil.test',
		],
		[
			'rejects relative URL',
			'/oauth2-1/authorize?redirect_uri=https%3A%2F%2Fclaude.ai%2Fapi%2Fmcp%2Fauth_callback&idp_hint=claude',
		],
		[
			'rejects URL with userinfo',
			'https://user@public-api.wordpress.com/oauth2-1/authorize?redirect_uri=https%3A%2F%2Fclaude.ai%2Fapi%2Fmcp%2Fauth_callback&idp_hint=claude',
		],
		[
			'rejects non-default port',
			'https://public-api.wordpress.com:8443/oauth2-1/authorize?redirect_uri=https%3A%2F%2Fclaude.ai%2Fapi%2Fmcp%2Fauth_callback&idp_hint=claude',
		],
		[ 'rejects empty string', '' ],
		[ 'rejects null', null ],
		[ 'rejects undefined', undefined ],
	] )( '%s', ( _label, url ) => {
		expect( isClaudeConnectorAuthorizeUrl( url ) ).toBe( false );
	} );
} );

describe( 'startClaudeConnectorAutoStart pageshow listener', () => {
	const CONNECTOR_URL =
		'https://public-api.wordpress.com/oauth2-1/authorize?redirect_uri=https%3A%2F%2Fclaude.ai%2Fapi%2Fmcp%2Fauth_callback&idp_hint=claude';
	const START_URL =
		'https://public-api.wordpress.com/wpcom/v2/social-oidc/claude/app-authorize?redirect_uri=https%3A%2F%2Fwordpress.com%2Flog-in%2Fclaude%2Fcallback&ux_mode=redirect';

	afterEach( () => {
		resetClaudeConnectorAutoStart();
		window.sessionStorage.clear();
		vi.restoreAllMocks();
	} );

	test( 'does not register a pageshow listener on module import', async () => {
		vi.resetModules();
		const addListenerSpy = vi.spyOn( window, 'addEventListener' );

		await import( '../claude-connector' );

		const pageShowCalls = addListenerSpy.mock.calls.filter( ( [ event ] ) => event === 'pageshow' );
		expect( pageShowCalls ).toHaveLength( 0 );
	} );

	test( 'registers pageshow only when auto-start fires and resets the guard on bfcache restore', () => {
		const replace = vi.spyOn( browserLocation, 'replace' ).mockImplementation( () => {} );
		const addListenerSpy = vi.spyOn( window, 'addEventListener' );

		expect( startClaudeConnectorAutoStart( CONNECTOR_URL, START_URL ) ).toBe( true );
		expect( replace ).toHaveBeenCalledTimes( 1 );
		expect( replace ).toHaveBeenCalledWith( START_URL );
		expect(
			addListenerSpy.mock.calls.filter( ( [ event ] ) => event === 'pageshow' )
		).toHaveLength( 1 );

		expect( startClaudeConnectorAutoStart( CONNECTOR_URL, START_URL ) ).toBe( false );

		window.dispatchEvent( Object.assign( new Event( 'pageshow' ), { persisted: false } ) );
		expect( startClaudeConnectorAutoStart( CONNECTOR_URL, START_URL ) ).toBe( false );

		window.dispatchEvent( Object.assign( new Event( 'pageshow' ), { persisted: true } ) );
		expect( startClaudeConnectorAutoStart( CONNECTOR_URL, START_URL ) ).toBe( true );
		expect( replace ).toHaveBeenCalledTimes( 2 );
	} );

	test( 'getClaudeConnectorFallbackRedirect requires an explicit claude service', () => {
		const isEnabledSpy = vi
			.spyOn( config, 'isEnabled' )
			.mockImplementation( ( flag ) => flag === 'sign-in-with-claude' );
		window.sessionStorage.setItem( CLAUDE_CONNECTOR_REDIRECT_KEY, CONNECTOR_URL );

		try {
			expect( getClaudeConnectorFallbackRedirect( null, undefined ) ).toBeNull();
			expect( getClaudeConnectorFallbackRedirect( null, null ) ).toBeNull();
			expect( getClaudeConnectorFallbackRedirect( null, 'google' ) ).toBeNull();
			expect( getClaudeConnectorFallbackRedirect( null, 'claude' ) ).toBe( CONNECTOR_URL );
		} finally {
			isEnabledSpy.mockRestore();
		}
	} );
} );
