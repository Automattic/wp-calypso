/**
 * @vitest-environment jsdom
 */
import config from '@automattic/calypso-config';
import { browserLocation } from '@automattic/calypso-url';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import {
	isClaudeConnectAwaitingLogin,
	startPendingClaudeConnect,
} from 'calypso/blocks/login/utils/pending-claude-connect';
import { PENDING_SOCIAL_LINK_KEY } from 'calypso/blocks/login/utils/pending-social-link';
import {
	getSocialLinkFallbackRedirect,
	saveSocialLinkRedirect,
	SOCIAL_LINK_REDIRECT_KEY,
} from 'calypso/blocks/login/utils/social-link-redirect';
import { getRedirectLoginStartUrl } from 'calypso/components/social-buttons/redirect-login-button';
import { redirectToLogout } from 'calypso/state/current-user/actions';
import chatGPTConnector from '..';
import { cancelChatGPTConnector } from '../redirect';
import { clearChatGPTConnectorRedirect, getChatGPTConnectorRedirect } from '../storage';

vi.mock( 'calypso/components/social-buttons/redirect-login-button', () => ( {
	getRedirectLoginStartUrl: vi.fn(
		() =>
			'https://public-api.wordpress.com/wpcom/v2/social-oidc/chatgpt/app-authorize?redirect_uri=https%3A%2F%2Fwordpress.com%2Flog-in%2Fchatgpt%2Fcallback&ux_mode=redirect'
	),
} ) );
vi.mock( 'calypso/components/social-buttons/utils', () => ( {
	getRedirectUri: () => 'https://wordpress.com/log-in/chatgpt/callback',
} ) );
vi.mock( 'calypso/state/current-user/actions', () => ( {
	redirectToLogout: vi.fn( () => ( { type: 'TEST_REDIRECT_TO_LOGOUT' } ) ),
} ) );
vi.mock( 'calypso/state/current-user/selectors', () => ( {
	isUserLoggedIn: ( state ) => Boolean( state.username ),
	getCurrentUserName: ( state ) => state.username,
} ) );

const ref = 'a'.repeat( 43 );
const search = '?resume=' + ref;
const entry = 'https://wordpress.com/log-in/chatgpt/connector' + search;
const resume = 'https://public-api.wordpress.com/oauth2-1/authorize/?chatgpt_resume=' + ref;
let replace;

function visit( username ) {
	const getState = () => ( { username } );
	const context = { store: { getState, dispatch: vi.fn() } };
	chatGPTConnector( context, vi.fn() );
	if ( context.primary ) {
		render( context.primary );
	}
}

beforeEach( () => {
	vi.spyOn( config, 'isEnabled' ).mockImplementation( ( key ) => key === 'sign-in-with-chatgpt' );
	vi.spyOn( window.history, 'replaceState' ).mockImplementation( () => {} );
	jsdom.reconfigure( { url: entry } );
	replace = vi.spyOn( browserLocation, 'replace' ).mockImplementation( () => {} );
} );

afterEach( () => {
	window.dispatchEvent( new PageTransitionEvent( 'pageshow', { persisted: true } ) );
	vi.unstubAllGlobals();
	vi.restoreAllMocks();
	vi.clearAllMocks();
	sessionStorage.clear();
	jsdom.reconfigure( { url: 'https://example.com/' } );
} );

test( 'new and returning visitors use website login with a clean destination after interrupted linking', () => {
	sessionStorage.setItem( PENDING_SOCIAL_LINK_KEY, 'previous' );
	sessionStorage.setItem( 'signup_redirect_to', '/old-signup' );
	startPendingClaudeConnect();
	visit();
	expect( isClaudeConnectAwaitingLogin() ).toBe( false );
	expect( getRedirectLoginStartUrl ).toHaveBeenCalledWith(
		'chatgpt',
		'https://wordpress.com/log-in/chatgpt/callback'
	);
	expect( sessionStorage.getItem( 'login_redirect_to' ) ).toBeNull();
	expect( getChatGPTConnectorRedirect() ).toBe( resume );
	expect( sessionStorage.getItem( PENDING_SOCIAL_LINK_KEY ) ).toBeNull();
	expect( sessionStorage.getItem( 'signup_redirect_to' ) ).toBeNull();
	expect( replace ).toHaveBeenCalledWith(
		'https://public-api.wordpress.com/wpcom/v2/social-oidc/chatgpt/app-authorize?redirect_uri=https%3A%2F%2Fwordpress.com%2Flog-in%2Fchatgpt%2Fcallback&ux_mode=redirect&chatgpt_resume=' +
			ref
	);
} );

test( 'a mismatch waits for explicit choice before returning to consent', async () => {
	const user = userEvent.setup();
	visit( 'river-demo' );
	expect( screen.getByText( /river-demo/ ) ).toBeVisible();
	expect( window.history.replaceState ).toHaveBeenCalledWith(
		{ ...window.history.state, path: '/log-in/chatgpt/connector' },
		'',
		'/log-in/chatgpt/connector'
	);
	expect( replace ).not.toHaveBeenCalled();
	await user.click( screen.getByRole( 'button', { name: /Continue/ } ) );
	expect( replace ).toHaveBeenCalledWith( resume );
	expect( redirectToLogout ).not.toHaveBeenCalled();
} );

test( 'switching logs out to ordinary WordPress login with only the approved consent destination', async () => {
	const user = userEvent.setup();
	startPendingClaudeConnect();
	visit( 'river-demo' );
	expect( isClaudeConnectAwaitingLogin() ).toBe( true );
	await user.click( screen.getByRole( 'button', { name: /Log out/ } ) );
	expect( isClaudeConnectAwaitingLogin() ).toBe( false );
	expect( redirectToLogout ).toHaveBeenCalledOnce();
	const target = new URL( vi.mocked( redirectToLogout ).mock.calls[ 0 ][ 0 ] );
	expect( target.origin + target.pathname ).toBe( 'https://wordpress.com/log-in' );
	expect( [ ...target.searchParams ] ).toEqual( [ [ 'redirect_to', resume ] ] );
	expect( replace ).not.toHaveBeenCalled();
	expect( getRedirectLoginStartUrl ).not.toHaveBeenCalled();
	expect( sessionStorage.getItem( 'login_redirect_to' ) ).toBeNull();
	expect( getChatGPTConnectorRedirect() ).toBe( resume );
} );

test( 'switching accounts keeps the user logged in when saving the handoff fails', async () => {
	const user = userEvent.setup();
	visit( 'river-demo' );
	vi.spyOn( Storage.prototype, 'setItem' ).mockImplementation( () => {
		throw new DOMException( 'Storage full', 'QuotaExceededError' );
	} );

	await user.click( screen.getByRole( 'button', { name: /Log out/ } ) );

	expect( redirectToLogout ).not.toHaveBeenCalled();
	expect( replace ).not.toHaveBeenCalled();
	expect( screen.getByText( /Please restart the connection from ChatGPT/ ) ).toBeVisible();
} );

test( 'decline returns to the server without disturbing an unrelated login', async () => {
	const user = userEvent.setup();
	sessionStorage.setItem( 'login_redirect_to', '/home' );
	visit( 'river-demo' );
	await user.click( screen.getByRole( 'button', { name: /Cancel/ } ) );
	expect( replace ).toHaveBeenCalledWith( resume + '&decline=1' );
	expect( sessionStorage.getItem( 'login_redirect_to' ) ).toBe( '/home' );
} );

test( 'a cancelled login clears its destination and back navigation does not restart it', () => {
	visit();
	expect( cancelChatGPTConnector() ).toBe( true );
	expect( sessionStorage.getItem( 'login_redirect_to' ) ).toBeNull();
	window.dispatchEvent( new PageTransitionEvent( 'pageshow', { persisted: true } ) );
	expect( replace ).toHaveBeenCalledTimes( 2 );
	expect( replace ).toHaveBeenLastCalledWith( resume + '&decline=1' );
} );

test.each( [
	'',
	'?resume=x',
	search + '&resume=' + ref,
	search + '&login_hint=ignored',
	search + '&access_token=ignored',
] )( 'rejects malformed or ambiguous query %s', ( query ) => {
	jsdom.reconfigure( { url: 'https://wordpress.com/log-in/chatgpt/connector' + query } );
	visit();
	expect( screen.getByText( /restart/ ) ).toBeVisible();
	expect( replace ).not.toHaveBeenCalled();
} );

test( 'disabled sign-in cannot start or resume', () => {
	config.isEnabled.mockReturnValue( false );
	visit();
	expect( cancelChatGPTConnector( resume ) ).toBe( false );
	expect( replace ).not.toHaveBeenCalled();
} );

test.each( [
	'/home',
	'https://public-api.wordpress.com/oauth2-1/authorize?idp_hint=claude',
	resume + '&redirect_to=other',
	resume.replace( '.com/', '.com.example/' ),
] )( 'does not cancel other destinations %s', ( url ) => {
	expect( cancelChatGPTConnector( url ) ).toBe( false );
	expect( replace ).not.toHaveBeenCalled();
} );

test( 'an ordinary login after back navigation drops only the abandoned resume URL', () => {
	visit();
	clearChatGPTConnectorRedirect();
	expect( sessionStorage.getItem( 'login_redirect_to' ) ).toBeNull();
	sessionStorage.setItem( 'login_redirect_to', '/home' );
	clearChatGPTConnectorRedirect();
	expect( sessionStorage.getItem( 'login_redirect_to' ) ).toBe( '/home' );
} );

test( 'unavailable storage stops login before leaving the page', () => {
	vi.stubGlobal( 'sessionStorage', undefined );
	visit();
	expect( replace ).not.toHaveBeenCalled();
	expect( screen.getByText( /restart/ ) ).toBeVisible();
} );

test( 'repeat routing starts once and a restored page waits for a fresh visit', () => {
	visit();
	visit();
	expect( replace ).toHaveBeenCalledOnce();
	window.dispatchEvent( new PageTransitionEvent( 'pageshow', { persisted: true } ) );
	expect( replace ).toHaveBeenCalledOnce();
	visit();
	expect( replace ).toHaveBeenCalledTimes( 2 );
} );

test( 'disabled sign-in discards a previously live handoff', () => {
	visit();
	saveSocialLinkRedirect( 'chatgpt', '/home' );
	expect( getSocialLinkFallbackRedirect( '/other', 'chatgpt' ) ).toBe( '/other' );
	expect( getSocialLinkFallbackRedirect( null, 'chatgpt' ) ).toBe( resume );
	sessionStorage.setItem( 'claude_connector_redirect_to', 'unrelated' );
	config.isEnabled.mockReturnValue( false );
	expect( getSocialLinkFallbackRedirect( null, 'chatgpt' ) ).toBeNull();
	expect( sessionStorage.getItem( SOCIAL_LINK_REDIRECT_KEY ) ).toBeNull();
	expect( sessionStorage.getItem( 'chatgpt_connector_redirect_to' ) ).toBeNull();
	expect( sessionStorage.getItem( 'claude_connector_redirect_to' ) ).toBe( 'unrelated' );
	expect( getChatGPTConnectorRedirect() ).toBeNull();
	config.isEnabled.mockReturnValue( true );
	expect( getChatGPTConnectorRedirect() ).toBeNull();
} );

test.each( [ -1, 1800000 ] )( 'rejects a handoff aged %i milliseconds', ( age ) => {
	const now = Date.now();
	const clock = vi.spyOn( Date, 'now' ).mockReturnValue( now );
	visit();
	clock.mockReturnValue( now + age );
	expect( getChatGPTConnectorRedirect() ).toBeNull();
	clock.mockReturnValue( now );
	expect( getChatGPTConnectorRedirect() ).toBeNull();
} );

test( 'storage cannot change the destination to another host', () => {
	visit();
	const key = 'chatgpt_connector_redirect_to';
	const stored = sessionStorage.getItem( key );
	sessionStorage.setItem( key, stored.replace( 'wordpress.com', 'wordpress.com.example' ) );
	expect( getChatGPTConnectorRedirect() ).toBeNull();
	expect( sessionStorage.getItem( key ) ).toBeNull();
} );
