/**
 * @vitest-environment jsdom
 */
import { getTrackingPrefs } from '@automattic/calypso-analytics';
import config from '@automattic/calypso-config';
import page from '@automattic/calypso-router';
import { browserLocation } from '@automattic/calypso-url';
import { combineReducers, createStore } from 'redux';
import { vi } from 'vitest';
import {
	CLAUDE_CONNECTOR_REDIRECT_KEY,
	resetClaudeConnectorAutoStart,
	saveClaudeConnectorRedirect,
	startClaudeConnectorAutoStart,
} from 'calypso/blocks/login/utils/claude-connector';
import {
	awaitClaudeConnectReturn,
	PENDING_CLAUDE_CONNECT_KEY,
} from 'calypso/blocks/login/utils/pending-claude-connect';
import {
	rememberLoginRedirect,
	saveSocialLinkRedirect,
	SOCIAL_LINK_REDIRECT_KEY,
} from 'calypso/blocks/login/utils/social-link-redirect';
import { saveMcpOAuthHandoff } from 'calypso/lib/login/mcp-oauth-attempt';
import { recordMcpOAuthStep } from 'calypso/lib/login/mcp-oauth-step';
import { login as getLoginPath } from 'calypso/lib/paths';
import { addQueryArgs } from 'calypso/lib/url';
import loginReducer from 'calypso/state/login/reducer';
import { setRoute } from 'calypso/state/route/actions';
import { queryReducer } from 'calypso/state/route/query/reducer';
import getCurrentQueryArguments from 'calypso/state/selectors/get-current-query-arguments';
import {
	bindChatGPTConnectorRedirect,
	getChatGPTConnectorRedirect,
	getConnectorRequest,
	saveChatGPTConnectorRedirect,
} from '../chatgpt-connector/storage';
import { login, magicLoginUse } from '../controller';
import {
	captureMcpOAuthLogin,
	continueMcpOAuthLogin,
	getMcpOAuthLoginAttempt,
	getMcpOAuthSignupAttempt,
	matchMcpOAuthLoginAttempt,
} from '../mcp-oauth-context';

vi.mock( '@automattic/calypso-analytics', async ( importOriginal ) => ( {
	...( await importOriginal() ),
	getTrackingPrefs: vi.fn(),
	recordTracksEvent: vi.fn(),
} ) );
vi.mock( '@automattic/calypso-router' );

const now = 1800000000;
const attempt = { attempt_id: 'a'.repeat( 32 ), integration: 'chatgpt', expires: now + 900 };
const other = { ...attempt, attempt_id: 'b'.repeat( 32 ), integration: 'claude' };

function signup( search, apple ) {
	return getMcpOAuthSignupAttempt(
		search,
		Object.fromEntries( new URLSearchParams( search ) ),
		apple
	);
}

function request() {
	return getConnectorRequest( '?resume=' + 'r'.repeat( 43 ) );
}

function destination( { integration, attempt_id, expires } ) {
	const claude = integration === 'claude';
	return (
		'https://public-api.wordpress.com/oauth2-1/authorize/?' +
		new URLSearchParams( {
			client_id: 'fixture',
			redirect_uri: claude ? 'https://claude.ai/fixture' : 'https://chatgpt.com/fixture',
			response_type: 'code',
			resource: 'https://example.com/mcp',
			scope: 'read write',
			state: 'fixture',
			code_challenge: 'x'.repeat( 43 ),
			code_challenge_method: 'S256',
			...( claude && { idp_hint: 'claude' } ),
			oauth2_1_funnel_attempt: attempt_id,
			oauth2_1_funnel_signature: 'f'.repeat( 64 ),
			oauth2_1_funnel_integration: integration,
			oauth2_1_funnel_expires: String( expires ),
		} )
	);
}

const redirect = ( value ) => new URLSearchParams( { redirect_to: value } ).toString();

function route( {
	pathname = '/log-in',
	search = '',
	params = {},
	previous,
	loginState = {},
	signedIn = false,
	state,
} = {} ) {
	const query = Object.fromEntries( new URLSearchParams( search ) );
	const routeQuery = queryReducer( previous, setRoute( pathname, query ) );
	const store = {
		getState: () => ( {
			login: loginState,
			route: { query: routeQuery },
			currentUser: signedIn ? { id: 1, user: {} } : { id: null },
		} ),
	};
	const context = { query, querystring: search, params, pathname, state, store };
	captureMcpOAuthLogin( context );
	return { query: routeQuery, result: getMcpOAuthLoginAttempt( routeQuery.current ) };
}

function callback( service, options ) {
	return route( {
		pathname: '/log-in/' + service + '/callback',
		params: { socialService: service },
		search: 'service=' + service + '&code=fixture&state=fixture',
		...options,
	} ).result;
}

beforeEach( () => {
	vi.spyOn( Date, 'now' ).mockReturnValue( now * 1000 );
	vi.spyOn( config, 'isEnabled' ).mockReturnValue( true );
	vi.mocked( getTrackingPrefs ).mockReturnValue( { buckets: { analytics: true } } );
} );

afterEach( () => {
	vi.unstubAllGlobals();
	vi.restoreAllMocks();
	vi.clearAllMocks();
	sessionStorage.clear();
} );

describe( 'login route context', () => {
	it( 'follows the router query and ignores the sticky redirect on a fresh login', async () => {
		const store = createStore(
			combineReducers( { login: loginReducer, route: combineReducers( { query: queryReducer } ) } )
		);
		for ( const [ querystring, expected ] of [
			[ redirect( destination( attempt ) ), attempt ],
			[ '', null ],
			[ redirect( destination( other ) ), other ],
		] ) {
			const query = Object.fromEntries( new URLSearchParams( querystring ) );
			store.dispatch( setRoute( '/log-in', query ) );
			const next = vi.fn();
			await login(
				{ query, querystring, store, params: {}, path: '/log-in', pathname: '/log-in' },
				next
			);
			expect( next ).toHaveBeenCalledOnce();
			expect( getMcpOAuthLoginAttempt( getCurrentQueryArguments( store.getState() ) ) ).toEqual(
				expected
			);
		}
	} );

	it( 'rejects ambiguous, aliased and mixed outer destinations', () => {
		const valid = redirect( destination( attempt ) );
		for ( const extra of [ valid, 'redirect.to=x', 'redirect_to[]=x', 'oauth2_redirect=x' ] ) {
			expect( route( { search: valid + '&' + extra } ).result ).toBeNull();
		}
	} );

	it.each( [
		[ '/log-in/sms', { twoFactorAuthType: 'sms' }, { twoFactorAuth: {} } ],
		[ '/log-in/link', {}, { magicLogin: { requestEmailSuccess: true } } ],
		[ '/log-in/link', {}, { magicLogin: { isFetchingEmail: true } } ],
		[
			'/log-in/social-connect',
			{ flow: 'social-connect' },
			{ socialAccountLink: { isLinking: true } },
		],
	] )( 'continues only an active challenge on %s', ( pathname, params, loginState ) => {
		const previous = route( { search: redirect( destination( other ) ) } ).query;
		const options = { previous, pathname, params };
		continueMcpOAuthLogin( other );
		expect( route( options ).result ).toBeNull();
		expect( route( { ...options, loginState } ).result ).toEqual( other );
		expect( route( { ...options, loginState, search: 'redirect_to=/home' } ).result ).toBeNull();
		vi.mocked( Date.now ).mockReturnValue( ( now + 900 ) * 1000 );
		expect( route( { ...options, loginState } ).result ).toBeNull();
	} );

	it.each( [
		[ '/log-in/sms', { twoFactorAuthType: 'sms' }, { twoFactorAuth: {} } ],
		[
			'/log-in/social-connect',
			{ flow: 'social-connect' },
			{ socialAccountLink: { isLinking: true } },
		],
	] )( 'opens %s only for the login that led to it', ( pathname, params, loginState ) => {
		const previous = route( { search: redirect( destination( other ) ) } ).query;
		const open = ( origin, from = previous ) => {
			continueMcpOAuthLogin( origin );
			return route( { previous: from, pathname, params, loginState } );
		};
		expect( open( null ).result ).toBeNull();
		expect( open( attempt ).result ).toBeNull();
		expect( open( { ...other, integration: 'chatgpt' } ).result ).toBeNull();
		expect( open( { ...other, expires: now } ).result ).toBeNull();

		// A page that did not inherit it cannot pass it on, and the open login keeps its own.
		const apart = open( null );
		expect( open( other, apart.query ).result ).toBeNull();
		expect( getMcpOAuthLoginAttempt( previous.current ) ).toEqual( other );

		const next = open( { ...other, expires: now + 60 } );
		expect( next.result ).toEqual( { ...other, expires: now + 60 } );
		expect( route( { previous: next.query, pathname, params, loginState } ).result ).toEqual(
			next.result
		);
	} );

	it( 'matches an earlier step only on the same live connector, with the earlier deadline', () => {
		const query = route( { search: redirect( destination( other ) ) } ).query.current;
		const match = ( origin ) => matchMcpOAuthLoginAttempt( origin, query );
		expect( match( other ) ).toEqual( other );
		expect( match( { ...other, expires: now + 60 } ) ).toEqual( { ...other, expires: now + 60 } );
		for ( const origin of [
			null,
			undefined,
			attempt,
			{ ...other, integration: 'chatgpt' },
			{ ...other, expires: now },
		] ) {
			expect( match( origin ) ).toBeNull();
		}
		expect( matchMcpOAuthLoginAttempt( other, {} ) ).toBeNull();
		vi.mocked( Date.now ).mockReturnValue( ( now + 900 ) * 1000 );
		expect( match( { ...other, expires: now + 1200 } ) ).toBeNull();
	} );

	it( 'keeps the emailed destination only through the original query cleanup', () => {
		const pathname = '/log-in/link/use';
		const querystring = 'token=fixture&' + redirect( destination( other ) );
		const query = Object.fromEntries( new URLSearchParams( querystring ) );
		magicLoginUse( { path: pathname, pathname, querystring, query, params: {} }, vi.fn() );
		expect( page.replace ).toHaveBeenCalledWith( pathname, query );
		const clean = {
			path: pathname,
			pathname,
			querystring: '',
			query: {},
			params: {},
			state: query,
		};
		magicLoginUse( clean, vi.fn() );
		expect( getMcpOAuthLoginAttempt( clean.query ) ).toEqual( other );
		expect( clean.primary.props.redirectTo ).toBe( destination( other ) );
		expect( route( { pathname, state: { ...query } } ).result ).toBeNull();
	} );

	it( 'keeps the first local deadline when a slow clock sees a signed URL again', () => {
		const search = redirect( destination( attempt ) );
		vi.mocked( Date.now ).mockReturnValue( ( now - 60 ) * 1000 );
		const initial = route( { search } );
		expect( initial.result.expires ).toBe( now + 840 );
		expect( JSON.parse( sessionStorage.getItem( 'mcp_oauth_clock_caps' ) ) ).toEqual( {
			[ attempt.expires ]: now + 840,
		} );
		vi.mocked( Date.now ).mockReturnValue( ( now + 840 ) * 1000 );
		expect( route( { search, previous: initial.query } ).result ).toBeNull();
		expect( signup( search ) ).toBeNull();
	} );

	it( 'does not allow a stored clock cap to supply or extend a destination', () => {
		sessionStorage.setItem(
			'mcp_oauth_clock_caps',
			JSON.stringify( { [ attempt.expires ]: now + 1200 } )
		);
		expect( route().result ).toBeNull();
		expect( route( { search: redirect( destination( attempt ) ) } ).result ).toEqual( attempt );
	} );

	it( 'rewrites only valid clock caps and retains a spent cap until its server expiry', () => {
		const key = 'mcp_oauth_clock_caps';
		const spent = { ...attempt, expires: now + 100 };
		const next = { ...other, expires: now + 1200 };
		sessionStorage.setItem(
			key,
			JSON.stringify( {
				[ spent.expires ]: now - 200,
				[ now ]: now - 1,
				[ now + 10 ]: 'ignored',
				[ now + 20 ]: { attempt_id: attempt.attempt_id },
				[ now + 30 ]: now + 31,
				[ now + 40 ]: 1,
				[ now + 50 ]: now + 0.5,
				[ now + 60.5 ]: now,
				[ '0' + ( now + 70 ) ]: now,
				[ now + 1201 ]: now + 901,
			} )
		);
		const search = redirect( destination( next ) );
		expect( signup( search ) ).toEqual( { ...next, expires: now + 900 } );
		expect( JSON.parse( sessionStorage.getItem( key ) ) ).toEqual( {
			[ spent.expires ]: now - 200,
			[ next.expires ]: now + 900,
		} );
		expect( route( { search: redirect( destination( spent ) ) } ).result ).toBeNull();
		vi.mocked( Date.now ).mockReturnValue( spent.expires * 1000 );
		expect( route( { search } ).result.expires ).toBe( now + 900 );
		signup( redirect( destination( { ...attempt, expires: now + 1300 } ) ) );
		expect( JSON.parse( sessionStorage.getItem( key ) ) ).toEqual( {
			[ next.expires ]: now + 900,
			[ now + 1300 ]: now + 1000,
		} );
	} );

	it.each( [ '{', 'null', '[]', '"invalid"' ] )(
		'starts a fresh local window with malformed clock caps %s',
		( value ) => {
			sessionStorage.setItem( 'mcp_oauth_clock_caps', value );
			const search = redirect( destination( { ...attempt, expires: now + 960 } ) );
			expect( route( { search } ).result ).toEqual( attempt );
			vi.mocked( Date.now ).mockReturnValue( attempt.expires * 1000 );
			expect( signup( search ) ).toBeNull();
		}
	);
} );

describe( 'provider destinations', () => {
	it.each( [
		'service=google&code=fixture',
		'service=google&error=fixture',
		'code=fixture&state=fixture',
		'error=fixture&state=fixture',
		'service=google&code=fixture&error=fixture',
	] )( 'does not treat %s outside a login callback as a retry', ( response ) => {
		const connector = request();
		saveChatGPTConnectorRedirect( { ...connector, attempt } );
		expect( bindChatGPTConnectorRedirect( 'github', connector.redirectTo ) ).toBe( true );
		const search = response + '&' + redirect( connector.redirectTo );
		expect( route( { search } ).result ).toBeNull();
	} );

	it( 'keeps a switched connector ahead of login storage, even without attribution', () => {
		const connector = request();
		const search = 'service=google&code=fixture&' + redirect( connector.redirectTo );
		sessionStorage.setItem( 'login_redirect_to', destination( other ) );
		for ( const metadata of [ attempt, undefined ] ) {
			saveChatGPTConnectorRedirect( { ...connector, attempt: metadata } );
			bindChatGPTConnectorRedirect( 'google', connector.redirectTo );
			expect( callback( 'google' ) ).toEqual( metadata ?? null );
			expect( callback( 'google', { search } ) ).toEqual( metadata ?? null );
			expect( getChatGPTConnectorRedirect( 'google' ) ).toBe( connector.redirectTo );
		}
	} );

	it( 'uses the current redirect, then the saved login before a Claude auto-start', () => {
		expect( saveClaudeConnectorRedirect( destination( other ) ) ).toBe( true );
		sessionStorage.setItem( 'login_redirect_to', destination( attempt ) );
		saveMcpOAuthHandoff( attempt, 'claude' );
		expect(
			callback( 'claude', { search: 'service=claude&code=fixture&' + redirect( '/home' ) } )
		).toBeNull();
		expect( callback( 'claude' ) ).toEqual( attempt );
		sessionStorage.setItem( 'login_redirect_to', '/home' );
		expect( callback( 'claude' ) ).toBeNull();
		sessionStorage.removeItem( 'login_redirect_to' );
		expect( callback( 'claude' ) ).toBeNull();
		saveMcpOAuthHandoff( other, 'claude' );
		expect( callback( 'claude' ) ).toEqual( other );
		expect( sessionStorage.getItem( CLAUDE_CONNECTOR_REDIRECT_KEY ) ).toBe( destination( other ) );
		saveClaudeConnectorRedirect( destination( other ) );
		sessionStorage.setItem( 'signup_redirect_to', '/home' );
		expect( callback( 'claude' ) ).toBeNull();
		expect( sessionStorage.getItem( 'login_redirect_to' ) ).toBe( destination( other ) );
	} );

	it( 'uses only the signed-in Claude reconnect record and leaves expired records alone', () => {
		sessionStorage.setItem( 'login_redirect_to', destination( attempt ) );
		const reconnect = () => callback( 'claude', { signedIn: true } );
		expect( reconnect() ).toBeNull();
		awaitClaudeConnectReturn( '/home' );
		expect( reconnect() ).toBeNull();
		awaitClaudeConnectReturn( destination( other ) );
		expect( reconnect() ).toEqual( other );
		vi.mocked( Date.now ).mockReturnValue( ( now + 900 ) * 1000 );
		expect( reconnect() ).toBeNull();
		expect( sessionStorage.getItem( PENDING_CLAUDE_CONNECT_KEY ) ).not.toBeNull();
	} );

	it( 'uses login storage before a ChatGPT connector, then the generic focused link', () => {
		saveSocialLinkRedirect( 'chatgpt', destination( other ) );
		expect( callback( 'chatgpt' ) ).toEqual( other );
		saveChatGPTConnectorRedirect( { ...request(), attempt } );
		expect( callback( 'chatgpt' ) ).toEqual( attempt );
		sessionStorage.setItem( 'login_redirect_to', '/home' );
		expect( callback( 'chatgpt' ) ).toBeNull();
		expect( sessionStorage.getItem( SOCIAL_LINK_REDIRECT_KEY ) ).not.toBeNull();
	} );

	it( 'carries an active ownership proof past cleanup on a different provider', () => {
		saveChatGPTConnectorRedirect( { ...request(), attempt } );
		expect( callback( 'github' ) ).toBeNull();
		const socialAccountLink = {
			isLinking: true,
			email: 'fixture',
			authInfo: { service: 'chatgpt' },
		};
		const { query } = route( {
			params: { socialService: 'github' },
			pathname: '/log-in/github/callback',
			search: 'service=github&code=fixture',
			loginState: { socialAccountLink },
		} );
		sessionStorage.clear();
		expect( getMcpOAuthLoginAttempt( query.current ) ).toEqual( attempt );
	} );

	it( 'does not spend a return for an unrelated page or mismatched provider', () => {
		sessionStorage.setItem( 'login_redirect_to', destination( other ) );
		saveMcpOAuthHandoff( other, 'google' );
		expect( route().result ).toBeNull();
		for ( const search of [
			'service=google',
			'service=github&code=fixture',
			'service=google&code=fixture&error=fixture',
			'service=google&code=fixture&error=',
			'service=google&code=fixture&service=google',
		] ) {
			expect( callback( 'google', { search } ) ).toBeNull();
		}
		expect( callback( 'google', { search: 'service=google&error=fixture' } ) ).toEqual( other );
		expect( sessionStorage.getItem( 'login_redirect_to' ) ).toBe( destination( other ) );
	} );

	it( 'recognizes a Google redirect without service only on a matching route with state', () => {
		sessionStorage.setItem( 'login_redirect_to', destination( other ) );
		sessionStorage.setItem( 'signup_redirect_to', destination( attempt ) );
		saveMcpOAuthHandoff( other, 'google' );
		const search = 'code=fixture&state=fixture&scope=openid';
		expect( callback( 'google', { search } ) ).toEqual( other );
		expect( callback( 'claude', { search } ) ).toBeNull();
		expect( callback( 'google', { search: 'code=unrelated' } ) ).toBeNull();
		expect( signup( search ) ).toBeNull();
		saveMcpOAuthHandoff( attempt, 'google' );
		expect( signup( search ) ).toEqual( attempt );
		expect( signup( 'code=unrelated' ) ).toBeNull();
		expect( signup( search + '&service=' ) ).toBeNull();
	} );

	it( 'keeps the Apple return tied to the pending tab without consuming its state', () => {
		const state = { client_id: config( 'apple_oauth_client_id' ), state: 'fixture' };
		const apple = ( response ) =>
			route( {
				pathname: '/log-in/apple/callback',
				params: { socialService: 'apple' },
				search: 'null',
				state: response,
				previous: queryReducer( undefined, setRoute( '/log-in/apple/callback', {} ) ),
			} ).result;
		sessionStorage.setItem( 'login_redirect_to', destination( other ) );
		sessionStorage.setItem( 'signup_redirect_to', destination( attempt ) );
		saveMcpOAuthHandoff( other, 'apple' );
		expect( apple( state ) ).toBeNull();
		sessionStorage.setItem( 'siwa_state', state.state );
		expect( apple( state ) ).toEqual( other );
		saveMcpOAuthHandoff( attempt, 'apple' );
		expect( signup( '', state ) ).toEqual( attempt );
		for ( const bad of [
			{ ...state, state: 'different' },
			{ ...state, client_id: 'different' },
		] ) {
			saveMcpOAuthHandoff( other, 'apple' );
			expect( apple( bad ) ).toBeNull();
			saveMcpOAuthHandoff( attempt, 'apple' );
			expect( signup( '', bad ) ).toBeNull();
		}
		expect( sessionStorage.getItem( 'siwa_state' ) ).toBe( state.state );
	} );

	it( 'isolates two tab stores and keeps each page bound to its own attempt', () => {
		const visitTab = ( value ) => {
			const tab = new Map();
			vi.stubGlobal( 'sessionStorage', {
				getItem: ( key ) => tab.get( key ) ?? null,
				setItem: ( key, stored ) => tab.set( key, stored ),
			} );
			saveChatGPTConnectorRedirect( { ...request(), attempt: value } );
			return route( {
				pathname: '/log-in/chatgpt/callback',
				params: { socialService: 'chatgpt' },
				search: 'service=chatgpt&code=fixture&state=fixture',
			} ).query.current;
		};
		const second = { ...attempt, attempt_id: 'c'.repeat( 32 ) };
		const firstQuery = visitTab( attempt );
		const secondQuery = visitTab( second );
		expect( getMcpOAuthLoginAttempt( firstQuery ) ).toEqual( attempt );
		expect( getMcpOAuthLoginAttempt( secondQuery ) ).toEqual( second );
	} );

	it( 'drops attribution on a denied storage read and keeps explicit destinations usable', () => {
		vi.spyOn( Storage.prototype, 'getItem' ).mockImplementation( () => {
			throw new DOMException( 'Denied' );
		} );
		expect( callback( 'chatgpt' ) ).toBeNull();
		expect( signup( 'service=google&code=fixture' ) ).toBeNull();
		expect( route( { search: redirect( destination( other ) ) } ).result ).toEqual( other );
	} );
} );

describe( 'signup destinations', () => {
	it( 'accepts an explicit account or Stepper user query and a matching login bounce', () => {
		const search = redirect( destination( other ) );
		const stepper = 'https://wordpress.com/setup/onboarding/user?' + search;
		expect( signup( search ) ).toEqual( other );
		expect( route( { search: redirect( stepper ) } ).result ).toEqual( other );
		expect( route( { search: redirect( stepper.replace( '?', '/pt-br?' ) ) } ).result ).toEqual(
			other
		);
		expect( route( { search: redirect( stepper + '&redirect_to=other' ) } ).result ).toBeNull();
		expect( signup( search + '&redirect.to=other' ) ).toBeNull();
	} );

	describe( 'from the Stepper user step', () => {
		const userStep = '/setup/onboarding/user';
		const nextStep = '/setup/onboarding/domains';
		const target = '?' + redirect( destination( attempt ) );

		// Build the link as the step does. It passes both URLs without an origin.
		const visit = ( redirectTo, signupUrl, { locale, extra = {}, ...options } = {} ) => {
			const link = addQueryArgs( extra, getLoginPath( { redirectTo, signupUrl, locale } ) );
			const [ pathname, search ] = link.split( /\?(.*)/ );
			const params = new URLSearchParams( search );
			expect( params.get( 'redirect_to' ) ).toBe( redirectTo );
			expect( params.get( 'signup_url' ) ).toBe( signupUrl ?? null );
			return route( { pathname, search, ...options } ).result;
		};
		const email = { email_address: 'user@example.com' };

		it.each( [
			[ 'the log in link', nextStep + target, userStep ],
			[
				'the existing email redirect',
				nextStep + target,
				userStep,
				{ extra: { ...email, is_signup_existing_account: true } },
			],
			[ 'the existing account notice', userStep + target, userStep + target, { extra: email } ],
			[ 'a trailing slash', userStep + '/' + target, userStep + '/' + target ],
			[ 'other query parameters', nextStep + target + '&ref=fixture', userStep ],
			[
				'another flow',
				'/setup/ai-site-builder/site-spec' + target,
				'/setup/ai-site-builder/user',
			],
			[
				'a localized log in link',
				nextStep + '/pt-br' + target,
				userStep + '/pt-br',
				{ locale: 'pt-br' },
			],
			[
				'a localized notice',
				userStep + '/pt-br' + target,
				userStep + '/pt-br' + target,
				{ extra: email },
			],
		] )( 'accepts %s', ( label, redirectTo, signupUrl, options ) => {
			expect( visit( redirectTo, signupUrl, options ) ).toEqual( attempt );
		} );

		it.each( [
			[ 'no signup URL', nextStep + target, undefined ],
			[ 'no signup URL on the user step', userStep + target, undefined ],
			[ 'another flow', nextStep + target, '/setup/ai-site-builder/user' ],
			[
				'another flow on the user step',
				userStep + target,
				'/setup/ai-site-builder/user' + target,
			],
			[ 'another signup', nextStep + target, '/start/account' ],
			[ 'another step', nextStep + target, '/setup/onboarding/plans' ],
			[ 'the next step itself', nextStep + target, nextStep + target ],
			[ 'a missing locale', nextStep + '/pt-br' + target, userStep ],
			[ 'an extra locale', nextStep + target, userStep + '/pt-br' ],
			[ 'a different locale', nextStep + '/pt-br' + target, userStep + '/fr' ],
			[ 'an unexpected query', nextStep + target, userStep + '?ref=fixture' ],
			[ 'a different notice query', userStep + target, userStep + target + '&ref=fixture' ],
			[ 'an absolute URL', nextStep + target, 'https://wordpress.com' + userStep ],
			[ 'another host', nextStep + target, 'https://example.com' + userStep ],
			[ 'a protocol-relative host', nextStep + target, '//example.com' + userStep ],
		] )( 'rejects a pair with %s', ( label, redirectTo, signupUrl ) => {
			expect( visit( redirectTo, signupUrl ) ).toBeNull();
		} );

		// The notice names its own page twice, so a bad URL must not vouch for itself.
		it.each( [
			[ 'a protocol-relative host', '//example.com', '' ],
			[ 'a protocol-relative WordPress.com', '//wordpress.com', '' ],
			[ 'a backslash host', '/\\example.com', '' ],
			[ 'another origin', 'https://example.com', '' ],
			[ 'an insecure origin', 'http://wordpress.com', '' ],
			[ 'a lookalike host', 'https://wordpress.com.example.com', '' ],
			[ 'a host behind credentials', 'https://wordpress.com@example.com', '' ],
			[ 'leading whitespace', ' ', '' ],
			[ 'a fragment', '', '&ref=fixture#fixture' ],
			[ 'a duplicate destination', '', '&redirect_to=other' ],
			[ 'an aliased destination', '', '&redirect.to=other' ],
			[ 'a mixed destination', '', '&oauth2_redirect=other' ],
		] )( 'rejects %s', ( label, before, after ) => {
			const notice = before + userStep + target + after;
			expect( visit( notice, notice ) ).toBeNull();
			expect( visit( before + nextStep + target + after, userStep ) ).toBeNull();
		} );

		it.each( [
			'/setup/user',
			'/setup/../user',
			'/setup/onboarding/user/extra',
			'/setup/onboarding/user/pt-br/extra',
			'/start/onboarding/user',
			'setup/onboarding/user',
		] )( 'rejects the path %s', ( path ) => {
			expect( visit( path + target, path + target ) ).toBeNull();
			expect( visit( path.replace( 'user', 'domains' ) + target, path ) ).toBeNull();
		} );

		it.each( [
			[ 'no destination', '?ref=fixture' ],
			[ 'an unsigned destination', '?' + redirect( '/home' ) ],
			[ 'a second Stepper page', '?' + redirect( userStep + target ) ],
			[
				'no attempt ID',
				'?' + redirect( destination( attempt ).replace( /&oauth2_1_funnel_attempt=\w+/, '' ) ),
			],
			[ 'an expired attempt', '?' + redirect( destination( { ...attempt, expires: now } ) ) ],
		] )( 'ignores storage when the page has %s', ( label, search ) => {
			saveChatGPTConnectorRedirect( { ...request(), attempt } );
			sessionStorage.setItem( 'login_redirect_to', destination( attempt ) );
			expect( visit( nextStep + search, userStep ) ).toBeNull();
			expect( visit( userStep + search, userStep + search ) ).toBeNull();
		} );

		it.each( [ '/foo', '/zz-zz' ] )( 'rejects the unknown locale %s', ( locale ) => {
			const localized = userStep + locale;
			expect( visit( nextStep + locale + target, localized ) ).toBeNull();
			expect( visit( localized + target, localized + target ) ).toBeNull();
			expect( visit( 'https://wordpress.com' + localized + target ) ).toBeNull();
			for ( const saved of [ nextStep, userStep ] ) {
				sessionStorage.setItem( 'login_redirect_to', saved + locale + target );
				saveMcpOAuthHandoff( attempt, 'google' );
				expect( callback( 'google' ) ).toBeNull();
			}
		} );

		it( 'rejects a repeated signup URL', () => {
			const search = new URLSearchParams( {
				redirect_to: nextStep + target,
				signup_url: userStep,
			} ).toString();
			expect( route( { search } ).result ).toEqual( attempt );
			expect( route( { search: search + '&signup_url=other' } ).result ).toBeNull();
			expect( route( { search: search + '&signup.url=other' } ).result ).toBeNull();
		} );

		it( 'does not apply the pair to a provider callback', () => {
			const options = {
				pathname: '/log-in/google/callback',
				params: { socialService: 'google' },
				extra: { service: 'google', code: 'fixture' },
			};
			expect( visit( nextStep + target, userStep, options ) ).toBeNull();
			sessionStorage.setItem( 'login_redirect_to', nextStep + target );
			expect( callback( 'google' ) ).toBeNull();
		} );
	} );

	it( 'accepts only the matching signup resume on Google return, leaving login rules intact', () => {
		const connector = request();
		saveChatGPTConnectorRedirect( { ...connector, attempt } );
		const search = 'service=google&code=fixture';
		saveMcpOAuthHandoff( attempt, 'google' );
		sessionStorage.setItem(
			'signup_redirect_to',
			connector.redirectTo.replace( /r{43}$/, 'x'.repeat( 43 ) )
		);
		expect( signup( search ) ).toBeNull();
		sessionStorage.setItem( 'signup_redirect_to', connector.redirectTo );
		expect( signup( '' ) ).toBeNull();
		expect( signup( search ) ).toEqual( attempt );
		expect( sessionStorage.getItem( 'signup_redirect_to' ) ).toBe( connector.redirectTo );
		expect( getChatGPTConnectorRedirect() ).toBeNull();
	} );

	it.each( [
		[ 'login', ( { redirectTo } ) => bindChatGPTConnectorRedirect( 'google', redirectTo ) ],
		[ 'signup', ( { redirectTo } ) => sessionStorage.setItem( 'signup_redirect_to', redirectTo ) ],
	] )( 'keeps the attempt on pages reopened after an abandoned %s click', ( _, click ) => {
		const connector = request();
		saveChatGPTConnectorRedirect( { ...connector, attempt } );
		click( connector );
		const search = redirect( connector.redirectTo );
		expect( route( { search } ).result ).toEqual( attempt );
		expect( route( { pathname: '/log-in/link', search } ).result ).toEqual( attempt );
		expect( signup( search ) ).toEqual( attempt );
		const another = redirect( connector.redirectTo.replace( /r{43}$/, 'x'.repeat( 43 ) ) );
		expect( route( { search: another } ).result ).toBeNull();
		expect( signup( another ) ).toBeNull();
	} );

	it.each( [
		[ 'a signed destination', destination( other ), other ],
		[ 'an ordinary page', '/home', null ],
	] )( 'only a signup callback follows %s saved by an earlier click', ( _, saved, expected ) => {
		const connector = request();
		saveChatGPTConnectorRedirect( { ...connector, attempt } );
		expect( bindChatGPTConnectorRedirect( 'github', connector.redirectTo ) ).toBe( true );
		const search = redirect( connector.redirectTo );
		sessionStorage.setItem( 'signup_redirect_to', saved );
		expect( signup( search ) ).toEqual( attempt );
		expect( route( { search } ).result ).toEqual( attempt );
		saveMcpOAuthHandoff( other, 'github' );
		expect( signup( 'service=github&code=fixture&' + search ) ).toEqual( expected );
		expect( sessionStorage.getItem( 'signup_redirect_to' ) ).toBe( saved );
	} );

	it( 'keeps an explicit retry when Stepper saved the entire user step URL', () => {
		const connector = request();
		saveChatGPTConnectorRedirect( { ...connector, attempt } );
		const search = redirect( connector.redirectTo );
		const stepper = 'https://wordpress.com/setup/onboarding/user?' + search;
		sessionStorage.setItem( 'signup_redirect_to', stepper );
		expect( signup( search ) ).toEqual( attempt );
		expect( route( { search: redirect( stepper ) } ).result ).toEqual( attempt );
	} );

	it( 'follows a provider return to the user step URL that Stepper saved', () => {
		const connector = request();
		const stepper = 'https://wordpress.com/setup/onboarding/user?';
		saveChatGPTConnectorRedirect( { ...connector, attempt } );
		sessionStorage.setItem( 'signup_redirect_to', stepper + redirect( connector.redirectTo ) );
		expect( signup( 'service=github&code=fixture' ) ).toBeNull();
		saveMcpOAuthHandoff( attempt, 'github' );
		expect( signup( 'service=github&code=fixture' ) ).toEqual( attempt );
		const another = connector.redirectTo.replace( /r{43}$/, 'x'.repeat( 43 ) );
		sessionStorage.setItem( 'signup_redirect_to', stepper + redirect( another ) );
		expect( signup( 'service=github&code=fixture' ) ).toBeNull();
	} );

	it.each( [ 'code', 'error' ] )(
		'checks the signup provider for %s without a saved signup URL',
		( key ) => {
			const connector = request();
			saveChatGPTConnectorRedirect( { ...connector, attempt } );
			expect( bindChatGPTConnectorRedirect( 'github', connector.redirectTo ) ).toBe( true );
			const response = key + '=fixture&' + redirect( connector.redirectTo );
			expect( signup( 'service=github&' + response ) ).toEqual( attempt );
			expect( signup( 'service=google&' + response ) ).toBeNull();
		}
	);

	it( 'rejects a conflicting service even on the same signup resume', () => {
		const connector = request();
		saveChatGPTConnectorRedirect( { ...connector, attempt } );
		bindChatGPTConnectorRedirect( 'github', connector.redirectTo );
		sessionStorage.setItem( 'signup_redirect_to', connector.redirectTo );
		saveMcpOAuthHandoff( attempt, 'google' );
		expect( signup( 'service=google&code=fixture' ) ).toBeNull();
		saveMcpOAuthHandoff( attempt, 'github' );
		expect( signup( 'service=github&code=fixture' ) ).toEqual( attempt );
	} );
} );

describe( 'provider departures', () => {
	const services = [ 'google', 'github', 'paypal', 'claude', 'chatgpt' ];
	const nextStep = '/setup/onboarding/domains?' + redirect( destination( attempt ) );
	const paired = { redirect_to: nextStep, signup_url: '/setup/onboarding/user' };
	const direct = { redirect_to: destination( attempt ) };
	const handoff = ( service, origin ) =>
		recordMcpOAuthStep( origin, {
			step: 'provider_handoff',
			result: 'started',
			method: service === 'paypal' ? 'other' : service,
		} );
	// Leave a login page as its buttons do: save the destination, then hand off.
	const depart = ( service, query = {} ) => {
		const { result } = route( { search: new URLSearchParams( query ).toString() } );
		rememberLoginRedirect( query.redirect_to );
		handoff( service, result );
		return result;
	};

	it.each( services )( 'returns from %s to a paired Stepper login', ( service ) => {
		expect( depart( service, paired ) ).toEqual( attempt );
		expect( callback( service ) ).toEqual( attempt );
	} );

	it( 'checks an in-flight legacy handoff against the saved destination without rewriting it', () => {
		const origin = { ...attempt, expires: now + 60 };
		const legacy = JSON.stringify( { ...origin, method: 'google' } );
		sessionStorage.setItem( 'mcp_oauth_handoff', legacy );
		sessionStorage.setItem( 'login_redirect_to', destination( attempt ) );
		expect( callback( 'google' ) ).toEqual( origin );
		expect( callback( 'github' ) ).toBeNull();
		sessionStorage.setItem( 'signup_redirect_to', destination( other ) );
		expect( signup( 'service=google&code=fixture' ) ).toBeNull();
		sessionStorage.setItem( 'signup_redirect_to', destination( attempt ) );
		expect( signup( 'service=google&code=fixture' ) ).toEqual( origin );
		vi.mocked( Date.now ).mockReturnValue( origin.expires * 1000 );
		expect( signup( 'service=google&code=fixture' ) ).toBeNull();
		expect( sessionStorage.getItem( 'mcp_oauth_handoff' ) ).toBe( legacy );
	} );

	it.each( services )( 'keeps an ordinary %s login apart from an abandoned one', ( service ) => {
		depart( service, direct );
		expect( callback( service ) ).toEqual( attempt );
		expect( depart( service ) ).toBeNull();
		expect( sessionStorage.getItem( 'login_redirect_to' ) ).toBe( destination( attempt ) );
		expect( callback( service ) ).toBeNull();
	} );

	it.each( [
		[ 'no departure', () => {} ],
		[ 'another provider', () => handoff( 'github', attempt ) ],
		[
			'another attempt from the same second',
			() => handoff( 'google', { ...attempt, attempt_id: 'c'.repeat( 32 ) } ),
		],
		[ 'another connector', () => handoff( 'google', { ...attempt, integration: 'claude' } ) ],
	] )( 'rejects a saved destination with %s', ( label, leave ) => {
		sessionStorage.setItem( 'login_redirect_to', destination( attempt ) );
		leave();
		expect( callback( 'google' ) ).toBeNull();
	} );

	it.each( [
		[ 'departure', now + 60, now + 900 ],
		[ 'destination', now + 900, now + 60 ],
	] )( 'stops at the deadline of the %s', ( label, departure, saved ) => {
		sessionStorage.setItem( 'login_redirect_to', destination( { ...attempt, expires: saved } ) );
		handoff( 'google', { ...attempt, expires: departure } );
		expect( callback( 'google' ) ).toEqual( { ...attempt, expires: now + 60 } );
		vi.mocked( Date.now ).mockReturnValue( ( now + 60 ) * 1000 );
		expect( callback( 'google' ) ).toBeNull();
	} );

	it( 'still checks the Stepper pair before leaving and its query on return', () => {
		expect( depart( 'claude', { redirect_to: nextStep } ) ).toBeNull();
		expect( callback( 'claude' ) ).toBeNull();
		handoff( 'claude', attempt );
		expect( callback( 'claude' ) ).toEqual( attempt );
		for ( const extra of [ '&redirect_to=other', '&redirect.to=other', '&oauth2_redirect=x' ] ) {
			sessionStorage.setItem( 'login_redirect_to', nextStep + extra );
			expect( callback( 'claude' ) ).toBeNull();
		}
	} );

	it( 'does not return on evidence from before analytics was turned off', () => {
		depart( 'claude', direct );
		vi.mocked( getTrackingPrefs ).mockReturnValue( { buckets: { analytics: false } } );
		depart( 'claude', direct );
		expect( callback( 'claude' ) ).toBeNull();
	} );

	describe( 'when the callback page was opened again', () => {
		const later = { ...attempt, attempt_id: 'c'.repeat( 32 ), integration: 'claude' };
		const opened = ( ...entries ) => {
			const getEntriesByType = vi.fn( () => entries.map( ( type ) => ( { type } ) ) );
			vi.stubGlobal( 'performance', { getEntriesByType } );
		};
		const leaveDirect = () => depart( 'claude', { redirect_to: destination( later ) } );
		const leaveStepper = () =>
			depart( 'claude', {
				...paired,
				redirect_to: '/setup/onboarding/domains?' + redirect( destination( later ) ),
			} );
		const leaveConnector = () => {
			const { redirectTo } = request();
			saveChatGPTConnectorRedirect( { ...request(), attempt } );
			bindChatGPTConnectorRedirect( 'claude', redirectTo );
			return attempt;
		};
		const leaveAutomatically = () => {
			saveClaudeConnectorRedirect( destination( later ) );
			handoff( 'claude', later );
			sessionStorage.removeItem( 'login_redirect_to' );
			return later;
		};

		it.each( [ 'reload', 'back_forward' ] )(
			'leaves a signed-in Claude reconnect unattributed on %s',
			( type ) => {
				const reconnect = () => callback( 'claude', { signedIn: true } );
				awaitClaudeConnectReturn( destination( other ) );
				expect( reconnect() ).toEqual( other );
				if ( type === 'back_forward' ) {
					awaitClaudeConnectReturn( destination( later ) );
				}
				const pending = sessionStorage.getItem( PENDING_CLAUDE_CONNECT_KEY );
				opened( type );
				expect( reconnect() ).toBeNull();
				expect( sessionStorage.getItem( PENDING_CLAUDE_CONNECT_KEY ) ).toBe( pending );
			}
		);

		it.each( [
			[ 'direct', leaveDirect ],
			[ 'paired Stepper', leaveStepper ],
			[ 'bound connector', leaveConnector ],
			[ 'automatic Claude', leaveAutomatically ],
		] )( 'credits the %s login only on a first arrival', ( label, leave ) => {
			const expected = leave();
			expect( expected ).not.toBeNull();
			for ( const type of [ 'back_forward', 'reload' ] ) {
				opened( type );
				expect( callback( 'claude' ) ).toBeNull();
			}
			opened( 'navigate' );
			expect( callback( 'claude' ) ).toEqual( expected );
		} );

		it( 'keeps a return when the browser does not say how the page opened', () => {
			leaveDirect();
			opened();
			expect( callback( 'claude' ) ).toEqual( later );
			vi.stubGlobal( 'performance', {} );
			expect( callback( 'claude' ) ).toEqual( later );
		} );

		it.each( [ 'back_forward', 'reload' ] )(
			'keeps a destination named by the page itself after %s',
			( type ) => {
				opened( type );
				const search = redirect( destination( attempt ) );
				expect( route( { search } ).result ).toEqual( attempt );
				expect( route( { search: new URLSearchParams( paired ).toString() } ).result ).toEqual(
					attempt
				);
				expect( route( { pathname: '/log-in/link/use', search } ).result ).toEqual( attempt );
				expect( callback( 'google', { search: 'service=google&code=fixture&' + search } ) ).toEqual(
					attempt
				);
				expect( signup( search ) ).toEqual( attempt );
				expect( signup( 'service=google&code=fixture&' + search ) ).toEqual( attempt );
			}
		);
	} );

	describe( 'from signup', () => {
		const query = '?' + redirect( destination( attempt ) );
		const stepper = 'https://wordpress.com/setup/onboarding/user';
		const back = ( service ) => signup( 'service=' + service + '&code=fixture' );
		const save = ( value ) => sessionStorage.setItem( 'signup_redirect_to', value );

		describe.each( [
			[ 'classic', destination( attempt ) ],
			[ 'Stepper', stepper + query ],
			[ 'localized Stepper', stepper + '/pt-br' + query ],
			[ 'another flow', 'https://wordpress.com/setup/ai-site-builder/user/fr/' + query ],
		] )( '%s', ( label, saved ) => {
			it.each( services )( 'returns from %s only after its own departure', ( service ) => {
				save( saved );
				expect( back( service ) ).toBeNull();
				handoff( service, attempt );
				expect( back( service ) ).toEqual( attempt );
				expect( back( service === 'github' ? 'claude' : 'github' ) ).toBeNull();
				handoff( service, { ...attempt, attempt_id: 'c'.repeat( 32 ) } );
				expect( back( service ) ).toBeNull();
				handoff( service, null );
				expect( back( service ) ).toBeNull();
			} );
		} );

		it.each( [
			[ 'departure', now + 60, now + 900 ],
			[ 'destination', now + 900, now + 60 ],
		] )( 'stops at the deadline of the %s', ( label, departure, saved ) => {
			save( destination( { ...attempt, expires: saved } ) );
			handoff( 'github', { ...attempt, expires: departure } );
			expect( back( 'github' ) ).toEqual( { ...attempt, expires: now + 60 } );
			vi.mocked( Date.now ).mockReturnValue( ( now + 60 ) * 1000 );
			expect( back( 'github' ) ).toBeNull();
		} );

		it( 'needs a first arrival for a saved destination, including a connector', () => {
			const { redirectTo } = request();
			saveChatGPTConnectorRedirect( { ...request(), attempt } );
			for ( const saved of [ destination( attempt ), redirectTo ] ) {
				save( saved );
				handoff( 'github', null );
				expect( back( 'github' ) ).toBeNull();
				handoff( 'github', attempt );
				for ( const type of [ 'back_forward', 'reload', 'navigate' ] ) {
					vi.stubGlobal( 'performance', { getEntriesByType: () => [ { type } ] } );
					expect( back( 'github' ) ).toEqual( type === 'navigate' ? attempt : null );
				}
			}
		} );

		it( 'keeps a destination in the callback itself when none is saved', () => {
			const search = 'service=github&code=fixture&' + redirect( destination( attempt ) );
			expect( signup( search ) ).toEqual( attempt );
			save( '/home' );
			expect( signup( search ) ).toBeNull();
		} );

		it.each( [
			'http://wordpress.com/setup/onboarding/user/pt-br',
			'https://example.com/setup/onboarding/user/pt-br',
			'https://wordpress.com.example.com/setup/onboarding/user/pt-br',
			'https://wordpress.com@example.com/setup/onboarding/user/pt-br',
			'//wordpress.com/setup/onboarding/user/pt-br',
			'/setup/onboarding/user/pt-br',
			stepper + '/pt-br/extra',
			stepper + '/portuguese',
			stepper + '/foo',
			stepper + '/zz-zz',
			stepper + '/pt-br#',
			stepper.replace( '/user', '/domains/pt-br' ),
			stepper.replace( '/onboarding', '' ) + '/pt-br',
			stepper.replace( '/setup', '/start' ) + '/pt-br',
		] )( 'rejects %s even after a matching departure', ( saved ) => {
			handoff( 'github', attempt );
			save( saved + query );
			expect( back( 'github' ) ).toBeNull();
		} );

		it( 'checks the query of a localized Stepper page', () => {
			handoff( 'github', attempt );
			for ( const extra of [ '&redirect_to=x', '&redirect.to=x', '&oauth2_redirect=x', '#x' ] ) {
				save( stepper + '/pt-br' + query + extra );
				expect( back( 'github' ) ).toBeNull();
			}
		} );
	} );

	it.each( [
		[ 'valid', '', other ],
		[ 'mixed', '&oauth2_redirect=x', null ],
	] )(
		'keeps the %s Claude auto-start decision with only the dedicated redirect left',
		( _, extra, expected ) => {
			vi.spyOn( browserLocation, 'replace' ).mockImplementation( () => {} );
			const url = destination( other );
			const { result } = route( { search: redirect( url ) + extra } );
			expect( result ).toEqual( expected );
			expect( startClaudeConnectorAutoStart( url, '/provider', result ) ).toBe( true );
			resetClaudeConnectorAutoStart();
			expect( callback( 'claude' ) ).toEqual( expected );
			sessionStorage.removeItem( 'login_redirect_to' );
			expect( callback( 'claude' ) ).toEqual( expected );
			expect( sessionStorage.getItem( CLAUDE_CONNECTOR_REDIRECT_KEY ) ).toBe( url );
		}
	);

	it( 'matches the manual provider proving ownership for a stored Claude link', () => {
		const socialAccountLink = {
			isLinking: true,
			email: 'fixture',
			authInfo: { service: 'claude' },
		};
		const proof = () => callback( 'github', { loginState: { socialAccountLink } } );
		saveClaudeConnectorRedirect( destination( other ) );
		sessionStorage.removeItem( 'login_redirect_to' );
		handoff( 'github', other );
		expect( proof() ).toEqual( other );
		handoff( 'github', null );
		expect( proof() ).toBeNull();
	} );
} );
