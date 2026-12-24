/**
 * @vitest-environment jsdom
 */
import config from '@automattic/calypso-config';
import { browserLocation } from '@automattic/calypso-url';
import { render, screen } from '@testing-library/react';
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
import chatGPTConnector from '..';
import { cancelChatGPTConnector } from '../redirect';
import {
	bindChatGPTConnectorRedirect,
	captureChatGPTConnectorAttempt,
	clearChatGPTConnectorRedirect,
	getChatGPTConnectorContext,
	getChatGPTConnectorRedirect,
} from '../storage';

vi.mock( 'calypso/components/social-buttons/redirect-login-button', () => ( {
	getRedirectLoginStartUrl: vi.fn(
		() =>
			'https://public-api.wordpress.com/wpcom/v2/social-oidc/chatgpt/app-authorize?redirect_uri=https%3A%2F%2Fwordpress.com%2Flog-in%2Fchatgpt%2Fcallback&ux_mode=redirect'
	),
} ) );
vi.mock( 'calypso/components/social-buttons/utils', () => ( {
	getRedirectUri: () => 'https://wordpress.com/log-in/chatgpt/callback',
} ) );
vi.mock( 'calypso/state/current-user/selectors', () => ( {
	isUserLoggedIn: ( state ) => Boolean( state.username ),
	getCurrentUserName: ( state ) => state.username,
} ) );

const ref = 'a'.repeat( 43 );
const search = '?resume=' + ref;
const entry = 'https://wordpress.com/log-in/chatgpt/connector' + search;
const resume = 'https://public-api.wordpress.com/oauth2-1/authorize/?chatgpt_resume=' + ref;
const issuedAt = 1800000000;
const attempt = { attempt_id: 'b'.repeat( 32 ), integration: 'chatgpt', expires: issuedAt + 900 };
const fragment =
	'#' +
	new URLSearchParams( {
		oauth2_1_funnel_attempt: attempt.attempt_id,
		oauth2_1_funnel_integration: attempt.integration,
		oauth2_1_funnel_expires: String( attempt.expires ),
	} );
let replace;

function visit( username, initialConnector ) {
	const getState = () => ( { username } );
	const context = { store: { getState, dispatch: vi.fn() }, initialConnector };
	const next = vi.fn();
	chatGPTConnector( context, next );
	if ( context.primary ) {
		render( context.primary );
	}
	return { context, next };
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

describe( 'OAuth attribution', () => {
	beforeEach( () => {
		vi.spyOn( Date, 'now' ).mockReturnValue( issuedAt * 1000 );
		vi.mocked( window.history.replaceState ).mockRestore();
		jsdom.reconfigure( { url: entry + fragment } );
	} );

	test( 'a signed-in visit drops the fragment and resumes without writing to storage', () => {
		const stored = { ...sessionStorage };
		visit( 'river-demo' );
		expect( window.location.href ).toBe( entry );
		expect( replace.mock.calls ).toEqual( [ [ resume ] ] );
		expect( { ...sessionStorage } ).toEqual( stored );
	} );

	test( 'removes the fragment before boot and keeps it off the provider and consent URLs', () => {
		window.history.replaceState( { path: window.location.href, other: true }, '' );
		const captured = captureChatGPTConnectorAttempt();
		expect( window.location.href ).toBe( entry );
		expect( window.history.state ).toEqual( {
			path: window.location.pathname + search,
			other: true,
		} );
		visit( undefined, captured );
		expect( getChatGPTConnectorContext( 'chatgpt' ) ).toEqual( { redirectTo: resume, attempt } );
		expect( getChatGPTConnectorRedirect() ).toBe( resume );
		expect( replace ).toHaveBeenCalledOnce();
		const provider = new URL( replace.mock.calls[ 0 ][ 0 ] );
		expect( provider.hash ).toBe( '' );
		expect( [ ...provider.searchParams.keys() ] ).toEqual( [
			'redirect_uri',
			'ux_mode',
			'chatgpt_resume',
		] );
	} );

	test( 'a repeat entry keeps the first deadline even on a slow clock', () => {
		vi.mocked( Date.now ).mockReturnValue( ( issuedAt - 60 ) * 1000 );
		visit();
		expect( window.location.hash ).toBe( '' );
		window.dispatchEvent( new PageTransitionEvent( 'pageshow', { persisted: true } ) );
		vi.mocked( Date.now ).mockReturnValue( issuedAt * 1000 );
		visit();
		expect( replace ).toHaveBeenCalledTimes( 2 );
		expect( getChatGPTConnectorContext( 'chatgpt' ).attempt ).toEqual( {
			...attempt,
			expires: issuedAt + 840,
		} );
		vi.mocked( Date.now ).mockReturnValue( ( issuedAt + 840 ) * 1000 );
		expect( getChatGPTConnectorContext( 'chatgpt' ).attempt ).toBeNull();
		expect( getChatGPTConnectorRedirect() ).toBe( resume );
		window.dispatchEvent( new PageTransitionEvent( 'pageshow', { persisted: true } ) );
		jsdom.reconfigure( { url: entry + fragment } );
		visit();
		expect( getChatGPTConnectorContext( 'chatgpt' ).attempt ).toBeNull();
		expect( getChatGPTConnectorRedirect() ).toBe( resume );
	} );

	test( 'a repeat entry without the fragment keeps the attempt after an abandoned signup', () => {
		visit();
		sessionStorage.setItem( 'signup_redirect_to', resume );
		window.dispatchEvent( new PageTransitionEvent( 'pageshow', { persisted: true } ) );
		jsdom.reconfigure( { url: entry } );
		visit();
		expect( replace ).toHaveBeenCalledTimes( 2 );
		expect( getChatGPTConnectorContext( 'chatgpt' ) ).toEqual( { redirectTo: resume, attempt } );
	} );

	test( 'a method change binds the same window to exactly the new service', () => {
		visit();
		expect( getChatGPTConnectorContext( 'google' ) ).toBeNull();
		expect( getChatGPTConnectorContext( 'chatgpt', '/home' ) ).toBeNull();
		expect( bindChatGPTConnectorRedirect( 'google', resume ) ).toBe( true );
		expect( getChatGPTConnectorContext( 'chatgpt' ) ).toBeNull();
		expect( getChatGPTConnectorContext( 'google' ).attempt ).toEqual( attempt );
		vi.mocked( Date.now ).mockReturnValue( ( issuedAt + 900 ) * 1000 );
		expect( getChatGPTConnectorContext( 'google' ).attempt ).toBeNull();
		expect( getChatGPTConnectorRedirect( 'google' ) ).toBe( resume );
	} );

	test( 'an earlier capture and record cannot tag a different resume', () => {
		const captured = captureChatGPTConnectorAttempt();
		visit( undefined, captured );
		jsdom.reconfigure( { url: entry.replace( ref, 'c'.repeat( 43 ) ) } );
		visit( undefined, captured );
		expect( getChatGPTConnectorContext( 'chatgpt' ).attempt ).toBeNull();
		expect( getChatGPTConnectorRedirect() ).toBe( resume.replace( ref, 'c'.repeat( 43 ) ) );
	} );

	test.each( [ fragment + '&extra=1', fragment.replace( attempt.attempt_id, 'a'.repeat( 32 ) ) ] )(
		'a malformed or conflicting fragment is stripped without reuse (case %#)',
		( invalid ) => {
			visit();
			window.dispatchEvent( new PageTransitionEvent( 'pageshow', { persisted: true } ) );
			jsdom.reconfigure( { url: entry + invalid } );
			visit();
			expect( window.location.href ).toBe( entry );
			expect( getChatGPTConnectorContext( 'chatgpt' ).attempt ).toBeNull();
			expect( getChatGPTConnectorRedirect() ).toBe( resume );
		}
	);

	test( 'leaves unrelated fragments alone', () => {
		jsdom.reconfigure( { url: entry + '#unrelated' } );
		visit();
		expect( window.location.hash ).toBe( '#unrelated' );
		expect( getChatGPTConnectorContext( 'chatgpt' ).attempt ).toBeNull();
	} );

	test( 'history failures do not prevent login', () => {
		vi.spyOn( window.history, 'replaceState' ).mockImplementation( () => {
			throw new DOMException( 'History unavailable' );
		} );
		visit();
		expect( replace ).toHaveBeenCalledOnce();
		expect( getChatGPTConnectorContext( 'chatgpt' ).attempt ).toBeNull();
		expect( getChatGPTConnectorRedirect() ).toBe( resume );
	} );

	test( 'falls back to the original handoff when only that fits', () => {
		const setItem = Storage.prototype.setItem;
		vi.spyOn( Storage.prototype, 'setItem' ).mockImplementation( function ( key, value ) {
			if ( value.includes( 'attempt_id' ) ) {
				throw new DOMException( 'Storage full', 'QuotaExceededError' );
			}
			return setItem.call( this, key, value );
		} );
		visit();
		expect( replace ).toHaveBeenCalledOnce();
		expect( getChatGPTConnectorContext( 'chatgpt' ).attempt ).toBeNull();
		expect( getChatGPTConnectorRedirect() ).toBe( resume );
	} );

	test( 'rejects tampered metadata without changing or clearing the handoff', () => {
		visit();
		const key = 'chatgpt_connector_redirect_to';
		const record = JSON.parse( sessionStorage.getItem( key ) );
		for ( const invalid of [
			{ ...attempt, integration: 'claude' },
			{ ...attempt, expires: issuedAt + 1500 },
			{ ...attempt, attempt_id: ref },
			'malformed',
		] ) {
			const value = JSON.stringify( { ...record, attempt: invalid } );
			sessionStorage.setItem( key, value );
			expect( getChatGPTConnectorContext( 'chatgpt' ).attempt ).toBeNull();
			expect( getChatGPTConnectorRedirect() ).toBe( resume );
			expect( sessionStorage.getItem( key ) ).toBe( value );
		}
	} );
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

test( 'a signed-in user goes straight to consent, still signed in and with nothing decided', () => {
	sessionStorage.setItem( PENDING_SOCIAL_LINK_KEY, 'previous' );
	sessionStorage.setItem( 'login_redirect_to', '/home' );
	startPendingClaudeConnect();
	const stored = { ...sessionStorage };

	const { context, next } = visit( 'river-demo' );

	// The exact resume URL: it carries no approval or decline, so the server asks.
	expect( replace.mock.calls ).toEqual( [ [ resume ] ] );
	expect( context.primary ).toBeUndefined();
	expect( next ).not.toHaveBeenCalled();
	expect( context.store.dispatch ).not.toHaveBeenCalled();
	expect( getRedirectLoginStartUrl ).not.toHaveBeenCalled();
	expect( { ...sessionStorage } ).toEqual( stored );
} );

test( 'a signed-in user reaches consent when storage is unavailable', () => {
	vi.stubGlobal( 'sessionStorage', undefined );
	visit( 'river-demo' );
	expect( replace.mock.calls ).toEqual( [ [ resume ] ] );
} );

test( 'decline returns to the server without disturbing an unrelated login', () => {
	sessionStorage.setItem( 'login_redirect_to', '/home' );
	expect( cancelChatGPTConnector( resume ) ).toBe( true );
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

describe.each( [
	[ 'signed out', undefined ],
	[ 'signed in', 'river-demo' ],
] )( 'while %s', ( _, username ) => {
	test.each( [
		'',
		'?resume=x',
		'?resume=' + encodeURIComponent( resume ),
		search + '&resume=' + ref,
		search + '&login_hint=ignored',
		search + '&access_token=ignored',
	] )( 'rejects malformed or ambiguous query %s', ( query ) => {
		jsdom.reconfigure( { url: 'https://wordpress.com/log-in/chatgpt/connector' + query } );
		const { next } = visit( username );
		expect( screen.getByText( /restart/ ) ).toBeVisible();
		expect( next ).toHaveBeenCalledOnce();
		expect( replace ).not.toHaveBeenCalled();
	} );

	test( 'disabled sign-in cannot start or resume', () => {
		config.isEnabled.mockReturnValue( false );
		visit( username );
		expect( screen.getByText( /restart/ ) ).toBeVisible();
		expect( cancelChatGPTConnector( resume ) ).toBe( false );
		expect( replace ).not.toHaveBeenCalled();
	} );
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
