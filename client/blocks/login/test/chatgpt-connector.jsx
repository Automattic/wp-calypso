/**
 * @vitest-environment jsdom
 */
import config from '@automattic/calypso-config';
import { browserLocation } from '@automattic/calypso-url';
import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { applyMiddleware, createStore } from 'redux';
import { thunk } from 'redux-thunk';
import { vi } from 'vitest';
import Login from 'calypso/blocks/login';
import ErrorNotice from 'calypso/blocks/login/error-notice';
import LoginForm from 'calypso/blocks/login/login-form';
import SocialConnectPrompt from 'calypso/blocks/login/social-connect-prompt';
import { resetClaudeConnectorAutoStart } from 'calypso/blocks/login/utils/claude-connector';
import {
	isClaudeConnectAwaitingLogin,
	startPendingClaudeConnect,
} from 'calypso/blocks/login/utils/pending-claude-connect';
import { setUpPendingSocialLink } from 'calypso/blocks/login/utils/pending-social-link';
import {
	SOCIAL_LINK_REDIRECT_KEY,
	getSocialLinkFallbackRedirect,
} from 'calypso/blocks/login/utils/social-link-redirect';
import chatGPTConnector from 'calypso/login/chatgpt-connector';
import { getChatGPTConnectorRedirect } from 'calypso/login/chatgpt-connector/storage';
import {
	LOGIN_AUTH_ACCOUNT_TYPE_REQUEST_SUCCESS,
	MAGIC_LOGIN_REQUEST_LOGIN_EMAIL_FETCH,
	MAGIC_LOGIN_REQUEST_LOGIN_EMAIL_SUCCESS,
} from 'calypso/state/action-types';
import { loginUserWithTwoFactorVerificationCode } from 'calypso/state/login/actions/login-user-with-two-factor-verification-code';
import loginReducer from 'calypso/state/login/reducer';
import { getRedirectToSanitized, isTwoFactorEnabled } from 'calypso/state/login/selectors';
import noticesReducer from 'calypso/state/notices/reducer';
import initialReducer from 'calypso/state/reducer';
import { setRoute } from 'calypso/state/route/actions';
import routeReducer from 'calypso/state/route/reducer';
import { renderWithProvider } from 'calypso/test-helpers/testing-library';

const mockFlags = vi.hoisted( () => ( { claude: true } ) );
const mockWpcomPost = vi.hoisted( () => vi.fn() );
const mockRecordRegistration = vi.hoisted( () => vi.fn() );

vi.mock( '@automattic/calypso-analytics', async ( importOriginal ) => ( {
	...( await importOriginal() ),
	getTracksAnonymousUserId: vi.fn( () => 'anon-test-id' ),
} ) );

vi.mock( 'calypso/lib/analytics/signup', async ( importOriginal ) => ( {
	...( await importOriginal() ),
	recordRegistration: ( ...args ) => mockRecordRegistration( ...args ),
} ) );

vi.mock( '@automattic/calypso-config', async ( importOriginal ) => {
	const actual = await importOriginal();
	const isEnabled = ( flag ) =>
		[ 'sign-in-with-chatgpt', 'sign-in-with-paypal' ].includes( flag ) ||
		( flag === 'sign-in-with-claude' ? mockFlags.claude : actual.isEnabled( flag ) );
	const mocked = Object.assign( ( key ) => actual.default( key ), actual.default, { isEnabled } );
	return { ...actual, default: mocked, isEnabled };
} );

vi.mock( 'calypso/blocks/login/utils/get-blackbox-session-id', () => ( {
	getBlackboxSessionId: vi.fn().mockResolvedValue( undefined ),
} ) );

vi.mock( 'calypso/blocks/login/blackbox-challenge' );

vi.mock( 'calypso/lib/wp', () => ( {
	default: {
		req: {
			post: ( ...args ) => mockWpcomPost( ...args ),
		},
	},
} ) );

vi.mock( 'wpcom-proxy-request', () => ( {
	reloadProxy: vi.fn(),
} ) );

const GRANT = 'fixture-only';

function stubTrackedLocation( url = 'https://wordpress.com/log-in' ) {
	jsdom.reconfigure( { url } );
	vi.spyOn( window.history, 'replaceState' ).mockImplementation( () => {} );
	const assignCalls = [];
	const replaceCalls = [];
	vi.spyOn( browserLocation, 'assign' ).mockImplementation( ( to ) => assignCalls.push( to ) );
	vi.spyOn( browserLocation, 'replace' ).mockImplementation( ( to ) => replaceCalls.push( to ) );
	vi.spyOn( browserLocation, 'reload' ).mockImplementation( () => {} );
	return { assignCalls, replaceCalls };
}

function createTestStore( preloadedState = {} ) {
	const reducer = initialReducer
		.addReducer( [ 'login' ], loginReducer )
		.addReducer( [ 'route' ], routeReducer )
		.addReducer( [ 'notices' ], noticesReducer );
	return createStore( reducer, preloadedState, applyMiddleware( thunk ) );
}

function assertGrantNotStoredOrInLocation() {
	expect( window.location.href ).not.toContain( GRANT );
	expect( JSON.stringify( Object.entries( window.sessionStorage ) ) ).not.toContain( GRANT );
	expect( JSON.stringify( Object.entries( window.localStorage ) ) ).not.toContain( GRANT );
}

function errorResponse( status, data ) {
	return {
		ok: false,
		status,
		text: async () => JSON.stringify( { success: false, data } ),
	};
}

describe( 'ChatGPT connector login', () => {
	const originalFetch = window.fetch;
	const originalScrollTo = window.scrollTo;
	const mockFetch = vi.fn();

	beforeAll( () => {
		config.disable( 'blackbox' );
	} );

	beforeEach( () => {
		mockFlags.claude = true;
		resetClaudeConnectorAutoStart();
		window.fetch = mockFetch;
		window.scrollTo = vi.fn();
		mockFetch.mockReset();
		mockWpcomPost.mockReset();
		mockRecordRegistration.mockReset();
		window.sessionStorage.clear();
		window.localStorage.clear();
	} );

	afterEach( () => {
		mockFlags.claude = true;
		window.dispatchEvent( new PageTransitionEvent( 'pageshow', { persisted: true } ) );
		resetClaudeConnectorAutoStart();
		window.fetch = originalFetch;
		window.scrollTo = originalScrollTo;
		window.sessionStorage.clear();
		window.localStorage.clear();
		vi.restoreAllMocks();
		jsdom.reconfigure( { url: 'https://example.com/' } );
	} );

	let sequence = 0;
	const ref = 'q'.repeat( 43 );
	const resume = 'https://public-api.wordpress.com/oauth2-1/authorize/?chatgpt_resume=' + ref;
	const cookieName = '__Secure-wpcom_siwc_bind';
	const hasBinding = ( url ) =>
		jsdom.cookieJar
			.getCookiesSync( url )
			.some( ( c ) => c.key === cookieName && c.httpOnly && c.secure );
	function startConnector() {
		jsdom.cookieJar.setCookieSync(
			cookieName + '=synthetic; Secure; HttpOnly; SameSite=Lax; Path=/; Domain=.wordpress.com',
			resume
		);
		const start = stubTrackedLocation(
			'https://wordpress.com/log-in/chatgpt/connector?resume=' + ref
		);
		chatGPTConnector( { store: createTestStore() }, vi.fn() );
		expect( start.replaceCalls ).toHaveLength( 1 );
		const url = new URL( start.replaceCalls[ 0 ] );
		expect( url.origin + url.pathname ).toBe(
			'https://public-api.wordpress.com/wpcom/v2/social-oidc/chatgpt/app-authorize'
		);
		expect( url.searchParams.get( 'chatgpt_resume' ) ).toBe( ref );
		expect( url.searchParams.get( 'redirect_uri' ) ).toBe(
			'https://wordpress.com/log-in/chatgpt/callback'
		);
		expect( hasBinding( url.href ) ).toBe( true );
		expect( sessionStorage.getItem( 'login_redirect_to' ) ).toBeNull();
		expect( getChatGPTConnectorRedirect() ).toBe( resume );
	}
	function openCallback( result, switched = false, service = 'chatgpt' ) {
		if ( ! switched ) {
			startConnector();
		}
		const query =
			result === 'cancel'
				? { service, error: 'access_denied' }
				: { service, code: 'fixture-' + ++sequence, state: 'fixture' };
		const tracked = stubTrackedLocation(
			'https://wordpress.com/log-in/chatgpt/callback?' + new URLSearchParams( query )
		);
		const store = createTestStore( {
			route: {
				path: { current: '/log-in/chatgpt/callback' },
				query: { current: query, initial: query },
			},
		} );
		mockFetch.mockImplementation( async ( endpoint, options ) => {
			const sent = new URLSearchParams( options.body ).get( 'redirect_to' );
			if ( endpoint.includes( 'action=exchange-social-auth-code' ) ) {
				if ( result === 'exchange' ) {
					return errorResponse( 400, {
						errors: [ { code: 'invalid_auth_code', message: 'expired' } ],
					} );
				}
				return { ok: true, json: async () => ( { success: true, data: { access_token: GRANT } } ) };
			}
			if ( endpoint.includes( 'action=social-login-endpoint' ) ) {
				if ( result !== 'success' ) {
					return errorResponse( 400, {
						email: 'fixture@example.test',
						errors: [ { code: result, message: 'fixture' } ],
					} );
				}
				return {
					ok: true,
					json: async () => ( {
						success: true,
						data: {
							redirect_to: sent,
							user_id: 42,
							two_step_supported_auth_types: [ 'authenticator' ],
							two_step_nonce_authenticator: 'fixture',
						},
					} ),
				};
			}
			if ( endpoint.includes( 'action=login-endpoint' ) ) {
				return {
					ok: true,
					json: async () => ( {
						success: true,
						data: {
							redirect_to: sent,
							user_id: 42,
							two_step_supported_auth_types: [ 'authenticator' ],
							two_step_nonce_authenticator: 'fixture',
						},
					} ),
				};
			}
			return { ok: true, json: async () => ( { success: true, data: { type: 'regular' } } ) };
		} );
		const onSuccess = vi.fn();
		setUpPendingSocialLink( store, '/log-in/chatgpt/callback' );
		const { unmount } = renderWithProvider(
			<>
				<ErrorNotice />
				<LoginForm socialService="chatgpt" onSuccess={ onSuccess } />
			</>,
			{ store }
		);
		return { ...tracked, store, onSuccess, unmount };
	}
	function checkRequests( count ) {
		expect( mockFetch ).toHaveBeenCalledTimes( count );
		for ( const [ url, opts ] of mockFetch.mock.calls ) {
			expect( opts.credentials ).toBe( 'include' );
			expect( hasBinding( url ) ).toBe( true );
			expect( new URLSearchParams( opts.body ).get( 'service' ) ).toBe( 'chatgpt' );
		}
		expect( sessionStorage.getItem( 'login_redirect_to' ) ).toBeNull();
		assertGrantNotStoredOrInLocation();
	}
	test( 'actual callback exchanges once and login retains resume through two-step', async () => {
		const { store, onSuccess, replaceCalls } = openCallback( 'success' );
		await waitFor( () => expect( onSuccess ).toHaveBeenCalledOnce() );
		checkRequests( 2 );
		const body = new URLSearchParams( mockFetch.mock.calls[ 1 ][ 1 ].body );
		expect( body.get( 'redirect_to' ) ).toBe( resume );
		expect( body.get( 'access_token' ) ).toBe( GRANT );
		expect( isTwoFactorEnabled( store.getState() ) ).toBe( true );
		expect( getRedirectToSanitized( store.getState() ) ).toBe( resume );
		expect( hasBinding( resume ) ).toBe( true );
		expect( replaceCalls ).toEqual( [] );
	} );
	test( 'an exchange failure keeps the live request for an explicit return', async () => {
		const { replaceCalls } = openCallback( 'exchange' );
		const link = await screen.findByRole( 'link', { name: 'Return to ChatGPT' } );
		expect( replaceCalls ).toEqual( [] );
		expect( getChatGPTConnectorRedirect() ).toBe( resume );
		checkRequests( 1 );
		await userEvent.click( link );
		expect( replaceCalls ).toEqual( [ resume + '&decline=1' ] );
		expect( getChatGPTConnectorRedirect() ).toBeNull();
	} );
	test( 'retry after an unsuccessful exchange restarts authorization with the same reference', async () => {
		const { assignCalls, replaceCalls } = openCallback( 'exchange' );
		await screen.findByRole( 'link', { name: 'Return to ChatGPT' } );
		await userEvent.click( screen.getByRole( 'button', { name: /Continue with ChatGPT/i } ) );
		expect( new URL( assignCalls.at( -1 ) ).searchParams.get( 'chatgpt_resume' ) ).toBe( ref );
		expect( replaceCalls ).toEqual( [] );
		expect( getChatGPTConnectorRedirect() ).toBe( resume );
	} );
	test.each( [
		[ 'cancel', expect.stringContaining( 'connect with Claude' ) ],
		[ 'exchange', 'expired' ],
	] )(
		'a Claude %s error on the ChatGPT route stays with Claude',
		async ( result, expectedNotice ) => {
			const { replaceCalls, store } = openCallback( result, false, 'claude' );
			await waitFor( () =>
				expect(
					Object.values( store.getState().notices.items ).map( ( notice ) => notice.text )
				).toEqual( [ expectedNotice ] )
			);
			expect( replaceCalls ).toEqual( [] );
			expect( screen.queryByRole( 'link', { name: 'Return to ChatGPT' } ) ).toBeNull();
		}
	);
	test( 'provider cancellation declines once', async () => {
		const { replaceCalls, onSuccess } = openCallback( 'cancel' );
		await waitFor( () => expect( replaceCalls ).toEqual( [ resume + '&decline=1' ] ) );
		checkRequests( 0 );
		expect( onSuccess ).not.toHaveBeenCalled();
		expect( hasBinding( replaceCalls[ 0 ] ) ).toBe( true );
	} );
	test.each( [ 'grant_invalid', 'email_unverified', 'link_conflict', 'sign_in_failed' ] )(
		'callback %s waits for an explicit return',
		async ( result ) => {
			const { replaceCalls, onSuccess } = openCallback( result );
			const link = await screen.findByRole( 'link', { name: 'Return to ChatGPT' } );
			expect( replaceCalls ).toEqual( [] );
			expect( getChatGPTConnectorRedirect() ).toBeNull();
			await userEvent.click( link );
			await waitFor( () => expect( replaceCalls ).toEqual( [ resume + '&decline=1' ] ) );
			checkRequests( 2 );
			expect( onSuccess ).not.toHaveBeenCalled();
			expect( hasBinding( replaceCalls[ 0 ] ) ).toBe( true );
		}
	);

	test( 'existing account ownership proof preserves the resume destination', async () => {
		const { store, onSuccess, unmount } = openCallback( 'user_exists' );
		await screen.findByRole( 'button', { name: 'Email me a code' } );
		act( () =>
			store.dispatch( { type: LOGIN_AUTH_ACCOUNT_TYPE_REQUEST_SUCCESS, data: { type: 'regular' } } )
		);
		await userEvent.click( screen.getByRole( 'button', { name: 'Use your password instead' } ) );
		await waitFor( () => expect( screen.getByLabelText( /^password$/i ) ).toBeEnabled() );
		await userEvent.type( screen.getByLabelText( /^password$/i ), 'fixture' );
		await userEvent.click( screen.getByRole( 'button', { name: 'Log in and connect ChatGPT' } ) );
		await waitFor( () => expect( onSuccess ).toHaveBeenCalledOnce() );
		const request = mockFetch.mock.calls.find( ( [ url ] ) =>
			url.includes( 'action=login-endpoint' )
		);
		expect( new URLSearchParams( request[ 1 ].body ).get( 'redirect_to' ) ).toBe( resume );
		expect( onSuccess ).toHaveBeenCalledWith( resume );
		expect( isTwoFactorEnabled( store.getState() ) ).toBe( true );
		expect( getChatGPTConnectorRedirect() ).toBe( resume );
		expect( sessionStorage.getItem( SOCIAL_LINK_REDIRECT_KEY ) ).toBeNull();
		await act( async () => {
			await store.dispatch( loginUserWithTwoFactorVerificationCode( '123456', 'authenticator' ) );
		} );
		const second = mockFetch.mock.calls.find( ( [ url ] ) =>
			url.includes( 'action=two-step-authentication-endpoint' )
		);
		expect( new URLSearchParams( second[ 1 ].body ).get( 'two_step_nonce' ) ).toBe( 'fixture' );
		expect( getChatGPTConnectorRedirect() ).toBe( resume );
		unmount();
		await confirm( store );
	} );
	async function confirm( store ) {
		mockWpcomPost.mockImplementation( async ( path, body ) => ( {
			redirect_to: body?.redirect_to,
		} ) );
		const onSuccess = vi.fn();
		renderWithProvider( <SocialConnectPrompt onSuccess={ onSuccess } />, { store } );
		expect( mockWpcomPost ).not.toHaveBeenCalled();
		await userEvent.click( screen.getByRole( 'button', { name: 'Connect' } ) );
		await waitFor( () => expect( onSuccess ).toHaveBeenCalledOnce() );
		expect( mockWpcomPost ).toHaveBeenCalledWith(
			'/me/social-login/connect',
			expect.objectContaining( { service: 'chatgpt', redirect_to: resume } )
		);
		expect( getChatGPTConnectorRedirect() ).toBeNull();
		expect( getRedirectToSanitized( store.getState() ) ).toBe( resume );
	}
	test( 'a new account reaches explicit signup Continue with the grant in memory', async () => {
		vi.spyOn( HTMLFormElement.prototype, 'submit' ).mockImplementation( () => {} );
		mockWpcomPost.mockResolvedValue( {
			username: 'fixture',
			bearer_token: 'fixture',
			user_id: 777,
			email: 'fixture@example.test',
			created_account: true,
		} );
		openCallback( 'unknown_user' );
		await waitFor( () =>
			expect( document.querySelector( '.login__chatgpt-signup' ) ).not.toBeNull()
		);
		expect( mockWpcomPost ).not.toHaveBeenCalled();
		await userEvent.click( screen.getByRole( 'button', { name: 'Continue' } ) );
		await waitFor( () =>
			expect( document.querySelector( 'input[name="redirect_to"]' ) ).toHaveValue( resume )
		);
		expect( mockWpcomPost ).toHaveBeenCalledWith(
			'/users/social/new',
			expect.objectContaining( { service: 'chatgpt', access_token: GRANT } )
		);
		expect( getChatGPTConnectorRedirect() ).toBeNull();
	} );
	async function requestAndEnterCode( store ) {
		await userEvent.click( screen.getByRole( 'button', { name: 'Email me a code' } ) );
		// The send-login-email data layer isn't in the test store; answer it as the API does.
		act( () => {
			store.dispatch( { type: MAGIC_LOGIN_REQUEST_LOGIN_EMAIL_FETCH } );
			store.dispatch( {
				type: MAGIC_LOGIN_REQUEST_LOGIN_EMAIL_SUCCESS,
				response: { public_token: 'public-token' },
			} );
		} );
		await userEvent.click( await screen.findByLabelText( 'Verification code character 1 of 6' ) );
		await userEvent.keyboard( '123456' );
		await userEvent.click( screen.getByRole( 'button', { name: 'Verify code' } ) );
	}

	test( 'email proof and explicit connect', async () => {
		const { store, onSuccess, unmount } = openCallback( 'user_exists' );
		await screen.findByRole( 'button', { name: 'Email me a code' } );
		mockFetch.mockImplementation( async ( url, opts ) => ( {
			ok: true,
			json: async () => ( {
				success: true,
				data: { redirect_to: new URLSearchParams( opts.body ).get( 'redirect_to' ) },
			} ),
		} ) );
		await requestAndEnterCode( store );
		const sent = mockFetch.mock.calls.find( ( [ url ] ) => url.includes( 'action=magic-login' ) );
		expect( new URLSearchParams( sent[ 1 ].body ).get( 'redirect_to' ) ).toBe( resume );
		await waitFor( () => expect( onSuccess ).toHaveBeenCalledWith( resume ) );
		unmount();
		await confirm( store );
	} );
	test( 'GitHub proof survives a callback reload without sharing the destination with unrelated logins', async () => {
		const { unmount } = openCallback( 'user_exists' );
		await screen.findByRole( 'button', { name: 'Email me a code' } );
		await userEvent.click( screen.getByRole( 'button', { name: /GitHub/i } ) );
		expect( sessionStorage.getItem( 'login_redirect_to' ) ).toBeNull();
		expect( getChatGPTConnectorRedirect() ).toBe( resume );
		unmount();
		stubTrackedLocation( 'https://wordpress.com/log-in/github/callback' );
		const query = { service: 'github', code: 'fixture', state: 'fixture' };
		const store = createTestStore( {
			route: {
				path: { current: '/log-in/github/callback' },
				query: { initial: query, current: query },
			},
		} );
		setUpPendingSocialLink( store, '/log-in/github/callback' );
		expect( store.getState().login.socialAccountLink.isLinking ).toBe( true );
		mockFetch.mockImplementation( async ( url ) => ( {
			ok: true,
			json: async () => ( {
				success: true,
				data: url.includes( 'exchange-social-auth-code' )
					? { access_token: 'fixture' }
					: { type: 'regular' },
			} ),
		} ) );
		const success = vi.fn();
		const view = renderWithProvider( <LoginForm socialService="github" onSuccess={ success } />, {
			store,
		} );
		await waitFor( () => expect( success ).toHaveBeenCalledOnce() );
		const login = mockFetch.mock.calls
			.filter( ( [ url ] ) => url.includes( 'action=social-login-endpoint' ) )
			.at( -1 );
		expect( new URLSearchParams( login[ 1 ].body ).get( 'redirect_to' ) ).toBe( resume );
		view.unmount();
		await confirm( store );
	} );

	test( 'a regular ChatGPT login does not resume an abandoned connector request', async () => {
		startConnector();
		const { assignCalls } = stubTrackedLocation( 'https://wordpress.com/log-in' );
		const store = createTestStore();
		store.dispatch( setRoute( '/log-in', {} ) );
		renderWithProvider( <LoginForm onSuccess={ vi.fn() } />, { store } );

		await userEvent.click( screen.getByRole( 'button', { name: /Continue with ChatGPT/i } ) );

		expect( new URL( assignCalls[ 0 ] ).searchParams.has( 'chatgpt_resume' ) ).toBe( false );
		expect( getChatGPTConnectorRedirect() ).toBeNull();
	} );

	test( 'post-logout ChatGPT button starts the same connector and keeps it through code and Connect', async () => {
		startConnector();
		const { assignCalls } = stubTrackedLocation(
			'https://wordpress.com/log-in?redirect_to=' + encodeURIComponent( resume )
		);
		const store = createTestStore();
		store.dispatch( setRoute( '/log-in', { redirect_to: resume } ) );
		const initial = renderWithProvider( <LoginForm onSuccess={ vi.fn() } />, { store } );
		await userEvent.click( screen.getByRole( 'button', { name: /Continue with ChatGPT/i } ) );
		expect( new URL( assignCalls.at( -1 ) ).searchParams.get( 'chatgpt_resume' ) ).toBe( ref );
		expect( sessionStorage.getItem( 'login_redirect_to' ) ).toBeNull();
		initial.unmount();
		const proof = openCallback( 'user_exists', true );
		await screen.findByRole( 'button', { name: 'Email me a code' } );
		mockFetch.mockImplementation( async () => ( {
			ok: true,
			json: async () => ( { success: true, data: {} } ),
		} ) );
		await requestAndEnterCode( proof.store );
		await waitFor( () => expect( proof.onSuccess ).toHaveBeenCalledWith( resume ) );
		proof.unmount();
		await confirm( proof.store );
	} );
	test( 'a connector login ignores an abandoned Claude connection', async () => {
		startPendingClaudeConnect();
		startConnector();
		expect( isClaudeConnectAwaitingLogin() ).toBe( false );

		const { assignCalls } = stubTrackedLocation(
			'https://wordpress.com/log-in?redirect_to=' + encodeURIComponent( resume )
		);
		const query = { redirect_to: resume };
		const store = createTestStore( {
			login: {
				authAccountType: 'regular',
				redirectTo: { original: resume, sanitized: null },
			},
			route: {
				path: { current: '/log-in' },
				query: { current: query, initial: query },
			},
		} );
		mockFetch.mockResolvedValue( {
			ok: true,
			json: async () => ( { success: true, data: { redirect_to: resume } } ),
		} );
		renderWithProvider( <Login locale="en" isSocialFirst />, { store } );
		await userEvent.type( screen.getByLabelText( /email address or username/i ), 'me' );
		await userEvent.type( screen.getByLabelText( /^password$/i ), 'fixture{Enter}' );

		await waitFor( () => expect( assignCalls ).toEqual( [ resume ] ) );
	} );
	async function switchWith( service ) {
		startConnector();
		const { assignCalls } = stubTrackedLocation(
			'https://wordpress.com/log-in?redirect_to=' + encodeURIComponent( resume )
		);
		const store = createTestStore();
		store.dispatch( setRoute( '/log-in', { redirect_to: resume } ) );
		const view = renderWithProvider( <LoginForm onSuccess={ vi.fn() } />, { store } );
		await userEvent.click(
			screen.getByRole( 'button', { name: new RegExp( 'Continue with ' + service, 'i' ) } )
		);
		view.unmount();
		return assignCalls;
	}
	async function openProviderCallback( service ) {
		stubTrackedLocation( `https://wordpress.com/log-in/${ service }/callback` );
		const query = { service, code: 'fixture', state: 'fixture' };
		const store = createTestStore( {
			route: {
				path: { current: `/log-in/${ service }/callback` },
				query: { initial: query, current: query },
			},
		} );
		mockFetch.mockReset();
		mockFetch.mockResolvedValue( {
			ok: true,
			json: async () => ( { success: true, data: { access_token: 'fixture' } } ),
		} );
		const success = vi.fn();
		const view = renderWithProvider(
			<LoginForm socialService={ service } onSuccess={ success } />,
			{ store }
		);
		await waitFor( () => expect( success ).toHaveBeenCalledOnce() );
		view.unmount();
		const request = mockFetch.mock.calls.find( ( [ url ] ) =>
			url.includes( 'action=social-login-endpoint' )
		);
		return new URLSearchParams( request[ 1 ].body ).get( 'redirect_to' );
	}
	test( 'switching accounts with GitHub returns to consent once', async () => {
		const assignCalls = await switchWith( 'github' );
		expect( assignCalls ).toHaveLength( 1 );
		expect( assignCalls[ 0 ] ).toContain( '/hosting/github/app-authorize' );
		expect( assignCalls[ 0 ] ).not.toContain( ref );
		expect( sessionStorage.getItem( 'login_redirect_to' ) ).toBeNull();

		expect( await openProviderCallback( 'github' ) ).toBe( resume );
		expect( await openProviderCallback( 'github' ) ).not.toBe( resume );
	} );
	test( 'a GitHub switch does not redirect another provider callback', async () => {
		await switchWith( 'github' );
		expect( await openProviderCallback( 'paypal' ) ).not.toBe( resume );
		expect( await openProviderCallback( 'github' ) ).not.toBe( resume );
	} );
	test( 'a GitHub switch expires with the connector request', async () => {
		const now = Date.now();
		const clock = vi.spyOn( Date, 'now' ).mockReturnValue( now );
		await switchWith( 'github' );
		clock.mockReturnValue( now + 30 * 60 * 1000 );
		const redirectTo = await openProviderCallback( 'github' );
		clock.mockRestore();
		expect( redirectTo ).not.toBe( resume );
	} );
	test( 'choosing ChatGPT after going back from GitHub continues the connector', async () => {
		await switchWith( 'github' );
		expect( getChatGPTConnectorRedirect() ).toBeNull();
		const { assignCalls } = stubTrackedLocation(
			'https://wordpress.com/log-in?redirect_to=' + encodeURIComponent( resume )
		);
		const store = createTestStore();
		store.dispatch( setRoute( '/log-in', { redirect_to: resume } ) );
		renderWithProvider( <LoginForm onSuccess={ vi.fn() } />, { store } );
		await userEvent.click( screen.getByRole( 'button', { name: /Continue with ChatGPT/i } ) );
		expect( new URL( assignCalls[ 0 ] ).searchParams.get( 'chatgpt_resume' ) ).toBe( ref );
		expect( getChatGPTConnectorRedirect() ).toBe( resume );
	} );
	test( 'abandoning the connector does not redirect a Google callback', async () => {
		startConnector();
		stubTrackedLocation( 'https://wordpress.com/log-in/google/callback' );
		const query = { service: 'google', code: 'fixture', state: 'fixture' };
		const store = createTestStore( {
			route: {
				path: { current: '/log-in/google/callback' },
				query: { initial: query, current: query },
			},
		} );
		const success = vi.fn();
		mockFetch.mockResolvedValue( {
			ok: true,
			json: async () => ( {
				success: true,
				data: { access_token: 'fixture', id_token: 'fixture' },
			} ),
		} );
		renderWithProvider(
			<LoginForm
				socialService="google"
				socialServiceResponse={ { access_token: 'fixture' } }
				onSuccess={ success }
			/>,
			{ store }
		);
		await waitFor( () => expect( success ).toHaveBeenCalledOnce() );
		const request = mockFetch.mock.calls.find( ( [ url ] ) =>
			url.includes( 'action=social-login-endpoint' )
		);
		expect( new URLSearchParams( request[ 1 ].body ).get( 'redirect_to' ) ).not.toBe( resume );
		expect( getSocialLinkFallbackRedirect( null, 'chatgpt' ) ).toBeNull();
	} );
	test( 'canceling a link clears both keys and a new login gets no connector', async () => {
		const proof = openCallback( 'user_exists' );
		await userEvent.click(
			await screen.findByRole( 'button', { name: 'Use a different account' } )
		);
		expect( getSocialLinkFallbackRedirect( null, 'chatgpt' ) ).toBeNull();
		expect(
			mockFetch.mock.calls.filter( ( [ url ] ) =>
				url.includes( 'action=exchange-social-auth-code' )
			)
		).toHaveLength( 1 );
		expect( sessionStorage.getItem( 'login_pending_social_link' ) ).toBeNull();
		proof.unmount();
		mockFetch.mockClear();
		const next = openCallback( 'success', true );
		await waitFor( () => expect( next.onSuccess ).toHaveBeenCalledOnce() );
		expect(
			new URLSearchParams( mockFetch.mock.calls[ 1 ][ 1 ].body ).get( 'redirect_to' )
		).not.toBe( resume );
	} );
	test( 'failed signup drops both keys and offers an explicit return', async () => {
		mockWpcomPost.mockRejectedValue( new Error( 'fixture' ) );
		const { replaceCalls } = openCallback( 'unknown_user' );
		await waitFor( () =>
			expect( document.querySelector( '.login__chatgpt-signup' ) ).not.toBeNull()
		);
		await userEvent.click( screen.getByRole( 'button', { name: 'Continue' } ) );
		const link = await screen.findByRole( 'link', { name: 'Return to ChatGPT' } );
		expect( getSocialLinkFallbackRedirect( null, 'chatgpt' ) ).toBeNull();
		expect( replaceCalls ).toEqual( [] );
		await userEvent.click( link );
		expect( replaceCalls ).toEqual( [ resume + '&decline=1' ] );
	} );
} );
