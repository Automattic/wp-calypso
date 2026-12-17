/**
 * @vitest-environment jsdom
 */
import {
	captureChatGPTSettingsCallback,
	hasChatGPTSettingsCallback,
	stripChatGPTSettingsCallback,
} from '../callback';

describe( 'ChatGPT settings callback', () => {
	afterEach( () => {
		window.history.replaceState( {}, '', '/' );
	} );

	test.each( [ '/me/security/social-login', '/me/security/social-logins' ] )(
		'cleans %s before auth and redacts direct and nested diagnostics',
		( pathname ) => {
			const path = pathname + '?service=chatgpt&code=HC&state=SS';
			window.history.replaceState( { path, key: 'keep' }, '', path );
			captureChatGPTSettingsCallback();
			expect( window.location.pathname ).toBe( pathname );
			expect( window.location.search ).toBe( '' );
			expect( window.history.state ).toEqual( { path: pathname, key: 'keep' } );
			expect( stripChatGPTSettingsCallback( path ) ).toBe( pathname );
			expect(
				stripChatGPTSettingsCallback( '/log-in?redirect_to=' + encodeURIComponent( path ) )
			).toBe( '/log-in' );
		}
	);

	test.each( [
		'/me/security/social-login?service=claude&code=HC&state=SS',
		'/me/security/social-logins?service=github&code=HC&state=SS',
		'/log-in/chatgpt/callback?service=chatgpt&code=HC&state=SS',
		'/me/security/social-login?tab=security',
	] )( 'leaves %s alone', ( path ) => {
		window.history.replaceState( {}, '', path );
		captureChatGPTSettingsCallback();
		expect( window.location.pathname + window.location.search ).toBe( path );
		expect( stripChatGPTSettingsCallback( path ) ).toBe( path );
	} );

	test( 'reports a captured return only on the page it came back to', () => {
		const path = '/me/security/social-logins?service=chatgpt&code=HC&state=SS';
		window.history.replaceState( {}, '', path );
		captureChatGPTSettingsCallback();
		expect( hasChatGPTSettingsCallback() ).toBe( true );
		window.history.replaceState( {}, '', '/me/security' );
		expect( hasChatGPTSettingsCallback() ).toBe( false );
		window.history.replaceState( {}, '', '/me/security/social-logins?signin_chatgpt=1' );
		captureChatGPTSettingsCallback();
		expect( hasChatGPTSettingsCallback() ).toBe( false );
	} );
} );
