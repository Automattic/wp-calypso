/**
 * @vitest-environment jsdom
 */
import config from '@automattic/calypso-config';
import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { applyMiddleware, createStore } from 'redux';
import { thunk } from 'redux-thunk';
import { vi } from 'vitest';
import ErrorNotice from 'calypso/blocks/login/error-notice';
import LoginForm from 'calypso/blocks/login/login-form';
import SocialConnectPrompt from 'calypso/blocks/login/social-connect-prompt';
import {
	CLAUDE_CONNECTOR_REDIRECT_KEY,
	resetClaudeConnectorAutoStart,
} from 'calypso/blocks/login/utils/claude-connector';
import getToSAcceptancePayload from 'calypso/lib/tos-acceptance-tracking';
import { LOGIN_AUTH_ACCOUNT_TYPE_REQUEST_SUCCESS } from 'calypso/state/action-types';
import loginReducer from 'calypso/state/login/reducer';
import { getRedirectToSanitized, isTwoFactorEnabled } from 'calypso/state/login/selectors';
import noticesReducer from 'calypso/state/notices/reducer';
import initialReducer from 'calypso/state/reducer';
import routeReducer from 'calypso/state/route/reducer';
import { renderWithProvider } from 'calypso/test-helpers/testing-library';

const mockFlags = vi.hoisted( () => ( { claude: true } ) );
const mockWpcomPost = vi.hoisted( () => vi.fn() );

vi.mock( '@automattic/calypso-config', async ( importOriginal ) => {
	const actual = await importOriginal();
	const isEnabled = ( flag ) =>
		flag === 'sign-in-with-claude' ? mockFlags.claude : actual.isEnabled( flag );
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

const CONNECTOR_REDIRECT =
	'https://public-api.wordpress.com/oauth2-1/authorize?client_id=99&idp_hint=claude&response_type=code&state=oauth-state';
const LOOKALIKE_REDIRECT =
	'https://public-api.wordpress.com.evil.test/oauth2-1/authorize?idp_hint=claude';
const GRANT = 'SECRET-CLAUDE-GRANT-MARKER';

function stubTrackedLocation( initialHref = 'https://wordpress.com/log-in' ) {
	const parsed = new URL( initialHref );
	let currentHref = initialHref;
	const hrefWrites = [];
	const location = {
		host: parsed.host,
		hostname: parsed.hostname,
		origin: parsed.origin,
		pathname: parsed.pathname,
		search: parsed.search,
		get href() {
			return currentHref;
		},
		set href( value ) {
			currentHref = value;
			hrefWrites.push( value );
		},
		toString() {
			return currentHref;
		},
	};
	vi.stubGlobal( 'location', location );
	return { location, hrefWrites };
}

function createTestStore( preloadedState = {} ) {
	const reducer = initialReducer
		.addReducer( [ 'login' ], loginReducer )
		.addReducer( [ 'route' ], routeReducer )
		.addReducer( [ 'notices' ], noticesReducer );
	return createStore( reducer, preloadedState, applyMiddleware( thunk ) );
}

function getNoticeTexts( store ) {
	return Object.values( store.getState().notices.items ).map( ( notice ) => notice.text );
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

describe( 'Claude connector login flow', () => {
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
		window.sessionStorage.clear();
		window.localStorage.clear();
	} );

	afterEach( () => {
		mockFlags.claude = true;
		resetClaudeConnectorAutoStart();
		window.fetch = originalFetch;
		window.scrollTo = originalScrollTo;
		window.sessionStorage.clear();
		window.localStorage.clear();
		vi.unstubAllGlobals();
		vi.restoreAllMocks();
	} );

	test( 'auto-starts Claude on /log-in with a matching redirect_to, showing loader and terms and matching the click URL', async () => {
		const clickLocation = stubTrackedLocation( 'https://wordpress.com/log-in' );
		const clickStore = createTestStore( {
			route: { path: { current: '/log-in' }, query: { current: {}, initial: {} } },
		} );
		const { unmount } = renderWithProvider( <LoginForm onSuccess={ vi.fn() } />, {
			store: clickStore,
		} );
		await userEvent.click( screen.getByRole( 'button', { name: 'Continue with Claude' } ) );
		expect( clickLocation.hrefWrites ).toHaveLength( 1 );
		const clickUrl = clickLocation.hrefWrites[ 0 ];
		unmount();
		vi.unstubAllGlobals();
		window.sessionStorage.clear();
		resetClaudeConnectorAutoStart();

		const { hrefWrites } = stubTrackedLocation(
			`https://wordpress.com/log-in?redirect_to=${ encodeURIComponent( CONNECTOR_REDIRECT ) }`
		);
		window.sessionStorage.setItem( 'signup_redirect_to', 'https://wordpress.com/stale' );

		const store = createTestStore( {
			login: { redirectTo: { original: CONNECTOR_REDIRECT } },
			route: {
				path: { current: '/log-in' },
				query: {
					current: { redirect_to: CONNECTOR_REDIRECT },
					initial: { redirect_to: CONNECTOR_REDIRECT },
				},
			},
		} );

		renderWithProvider( <LoginForm onSuccess={ vi.fn() } />, { store } );

		expect( document.querySelector( '#usernameOrEmail' ) ).not.toBeInTheDocument();
		expect( screen.getByRole( 'status' ) ).toBeInTheDocument();
		expect(
			screen.getByText( /By continuing with any of the options below/i )
		).toBeInTheDocument();
		expect( window.sessionStorage.getItem( 'login_redirect_to' ) ).toBe( CONNECTOR_REDIRECT );
		expect( window.sessionStorage.getItem( 'signup_redirect_to' ) ).toBeNull();
		expect( hrefWrites ).toEqual( [ clickUrl ] );
	} );

	test( 'auto-starts at most once per page load across re-render and unmount/remount', () => {
		const { hrefWrites } = stubTrackedLocation(
			`https://wordpress.com/log-in?redirect_to=${ encodeURIComponent( CONNECTOR_REDIRECT ) }`
		);
		const initialState = {
			login: { redirectTo: { original: CONNECTOR_REDIRECT } },
			route: {
				path: { current: '/log-in' },
				query: {
					current: { redirect_to: CONNECTOR_REDIRECT },
					initial: { redirect_to: CONNECTOR_REDIRECT },
				},
			},
		};

		const store1 = createTestStore( initialState );
		const { rerender, unmount } = renderWithProvider( <LoginForm onSuccess={ vi.fn() } />, {
			store: store1,
		} );
		expect( hrefWrites ).toHaveLength( 1 );

		rerender( <LoginForm isSocialFirst onSuccess={ vi.fn() } /> );
		expect( hrefWrites ).toHaveLength( 1 );

		unmount();

		const store2 = createTestStore( initialState );
		renderWithProvider( <LoginForm onSuccess={ vi.fn() } />, { store: store2 } );
		expect( hrefWrites ).toHaveLength( 1 );
	} );

	test( 'leaves /log-in unchanged when sign-in-with-claude is off', () => {
		mockFlags.claude = false;
		const { hrefWrites } = stubTrackedLocation(
			`https://wordpress.com/log-in?redirect_to=${ encodeURIComponent( CONNECTOR_REDIRECT ) }`
		);
		const store = createTestStore( {
			login: { redirectTo: { original: CONNECTOR_REDIRECT } },
			route: {
				path: { current: '/log-in' },
				query: {
					current: { redirect_to: CONNECTOR_REDIRECT },
					initial: { redirect_to: CONNECTOR_REDIRECT },
				},
			},
		} );

		renderWithProvider( <LoginForm onSuccess={ vi.fn() } />, { store } );

		expect( document.querySelector( '#usernameOrEmail' ) ).toBeInTheDocument();
		expect( hrefWrites ).toEqual( [] );
		expect( window.sessionStorage.length ).toBe( 0 );
	} );

	test( 'leaves /log-in unchanged when redirect_to is a lookalike URL with the flag on', () => {
		const { hrefWrites } = stubTrackedLocation(
			`https://wordpress.com/log-in?redirect_to=${ encodeURIComponent( LOOKALIKE_REDIRECT ) }`
		);
		const store = createTestStore( {
			login: { redirectTo: { original: LOOKALIKE_REDIRECT } },
			route: {
				path: { current: '/log-in' },
				query: {
					current: { redirect_to: LOOKALIKE_REDIRECT },
					initial: { redirect_to: LOOKALIKE_REDIRECT },
				},
			},
		} );

		renderWithProvider( <LoginForm onSuccess={ vi.fn() } />, { store } );

		expect( document.querySelector( '#usernameOrEmail' ) ).toBeInTheDocument();
		expect( hrefWrites ).toEqual( [] );
		expect( window.sessionStorage.length ).toBe( 0 );
	} );

	test.each( [
		[ 'error=access_denied', 'access_denied' ],
		[ 'error=server_error', 'server_error' ],
	] )( 'returns to stored redirect_to and clears key on callback %s', async ( _label, error ) => {
		const { hrefWrites } = stubTrackedLocation(
			`https://wordpress.com/log-in/claude/callback?service=claude&error=${ error }`
		);
		window.sessionStorage.setItem( 'login_redirect_to', CONNECTOR_REDIRECT );

		const query = { service: 'claude', error };
		const store = createTestStore( {
			route: {
				path: { current: '/log-in/claude/callback' },
				query: { current: query, initial: query },
			},
		} );

		renderWithProvider( <LoginForm socialService="claude" onSuccess={ vi.fn() } />, { store } );

		await waitFor( () => expect( hrefWrites ).toEqual( [ CONNECTOR_REDIRECT ] ) );
		expect( window.sessionStorage.getItem( 'login_redirect_to' ) ).toBeNull();
		expect( window.sessionStorage.getItem( CLAUDE_CONNECTOR_REDIRECT_KEY ) ).toBeNull();
		expect( getNoticeTexts( store ) ).toEqual( [] );
	} );

	test( 'returns to stored redirect_to and clears key when code exchange fails', async () => {
		const { hrefWrites } = stubTrackedLocation(
			'https://wordpress.com/log-in/claude/callback?service=claude&code=HC&state=SS'
		);
		window.sessionStorage.setItem( 'login_redirect_to', CONNECTOR_REDIRECT );
		mockFetch.mockResolvedValueOnce(
			errorResponse( 400, {
				errors: [ { code: 'invalid_auth_code', message: 'Code expired' } ],
			} )
		);

		const query = { service: 'claude', code: 'HC', state: 'SS' };
		const store = createTestStore( {
			route: {
				path: { current: '/log-in/claude/callback' },
				query: { current: query, initial: query },
			},
		} );

		renderWithProvider( <LoginForm socialService="claude" onSuccess={ vi.fn() } />, { store } );

		await waitFor( () => expect( hrefWrites ).toEqual( [ CONNECTOR_REDIRECT ] ) );
		expect( window.sessionStorage.getItem( 'login_redirect_to' ) ).toBeNull();
		expect( window.sessionStorage.getItem( CLAUDE_CONNECTOR_REDIRECT_KEY ) ).toBeNull();
		expect( getNoticeTexts( store ) ).toEqual( [] );
	} );

	test.each( [ 'claude_email_unverified', 'claude_grant_invalid' ] )(
		'returns to stored redirect_to and clears key when loginSocialUser rejects with %s',
		async ( errorCode ) => {
			const { hrefWrites } = stubTrackedLocation(
				'https://wordpress.com/log-in/claude/callback?service=claude&code=HC&state=SS'
			);
			window.sessionStorage.setItem( 'login_redirect_to', CONNECTOR_REDIRECT );
			mockFetch.mockImplementation( async ( url ) => {
				if ( url.includes( 'action=exchange-social-auth-code' ) ) {
					return {
						ok: true,
						json: async () => ( { success: true, data: { access_token: GRANT } } ),
					};
				}
				return errorResponse( 400, {
					errors: [ { code: errorCode, message: 'Server rejected login' } ],
				} );
			} );

			const query = { service: 'claude', code: 'HC', state: 'SS' };
			const store = createTestStore( {
				route: {
					path: { current: '/log-in/claude/callback' },
					query: { current: query, initial: query },
				},
			} );

			renderWithProvider( <LoginForm socialService="claude" onSuccess={ vi.fn() } />, { store } );

			await waitFor( () => expect( hrefWrites ).toEqual( [ CONNECTOR_REDIRECT ] ) );
			expect( store.getState().login.socialAccount.requestError?.code ).toBe( errorCode );
			expect( window.sessionStorage.getItem( 'login_redirect_to' ) ).toBeNull();
			expect( window.sessionStorage.getItem( CLAUDE_CONNECTOR_REDIRECT_KEY ) ).toBeNull();
			assertGrantNotStoredOrInLocation();
		}
	);

	test( 'shows today notice and does not navigate on error when stored redirect_to fails the predicate', async () => {
		const { hrefWrites } = stubTrackedLocation(
			'https://wordpress.com/log-in/claude/callback?service=claude&error=access_denied'
		);
		window.sessionStorage.setItem( 'login_redirect_to', LOOKALIKE_REDIRECT );

		const query = { service: 'claude', error: 'access_denied' };
		const store = createTestStore( {
			route: {
				path: { current: '/log-in/claude/callback' },
				query: { current: query, initial: query },
			},
		} );

		renderWithProvider( <LoginForm socialService="claude" onSuccess={ vi.fn() } />, { store } );

		await waitFor( () =>
			expect( getNoticeTexts( store ) ).toEqual( [
				'Something went wrong when trying to connect with Claude. Please try again.',
			] )
		);
		expect( hrefWrites ).toEqual( [] );
	} );

	test( 'shows today notice and does not navigate on exchange failure when stored redirect_to fails the predicate', async () => {
		const { hrefWrites } = stubTrackedLocation(
			'https://wordpress.com/log-in/claude/callback?service=claude&code=HC&state=SS'
		);
		window.sessionStorage.setItem( 'login_redirect_to', LOOKALIKE_REDIRECT );
		mockFetch.mockResolvedValueOnce(
			errorResponse( 400, {
				errors: [ { code: 'invalid_auth_code', message: 'Code expired' } ],
			} )
		);

		const query = { service: 'claude', code: 'HC', state: 'SS' };
		const store = createTestStore( {
			route: {
				path: { current: '/log-in/claude/callback' },
				query: { current: query, initial: query },
			},
		} );

		renderWithProvider( <LoginForm socialService="claude" onSuccess={ vi.fn() } />, { store } );

		await waitFor( () => expect( getNoticeTexts( store ) ).toEqual( [ 'Code expired' ] ) );
		expect( hrefWrites ).toEqual( [] );
	} );

	test( 'does not navigate on loginSocialUser failure when stored redirect_to fails the predicate', async () => {
		const { hrefWrites } = stubTrackedLocation(
			'https://wordpress.com/log-in/claude/callback?service=claude&code=HC&state=SS'
		);
		window.sessionStorage.setItem( 'login_redirect_to', LOOKALIKE_REDIRECT );
		mockFetch.mockImplementation( async ( url ) => {
			if ( url.includes( 'action=exchange-social-auth-code' ) ) {
				return {
					ok: true,
					json: async () => ( { success: true, data: { access_token: GRANT } } ),
				};
			}
			return errorResponse( 400, {
				errors: [ { code: 'claude_email_unverified', message: 'Verify your email' } ],
			} );
		} );

		const query = { service: 'claude', code: 'HC', state: 'SS' };
		const store = createTestStore( {
			route: {
				path: { current: '/log-in/claude/callback' },
				query: { current: query, initial: query },
			},
		} );

		renderWithProvider(
			<>
				<ErrorNotice />
				<LoginForm socialService="claude" onSuccess={ vi.fn() } />
			</>,
			{ store }
		);

		expect( await screen.findByText( 'Verify your email' ) ).toBeVisible();
		expect( hrefWrites ).toEqual( [] );
	} );

	test( 'shows terms + Continue for unknown_user, submits /users/social/new once, and renders WpcomLoginForm without leaking the grant', async () => {
		stubTrackedLocation(
			'https://wordpress.com/log-in/claude/callback?service=claude&code=HC&state=SS'
		);
		const submitSpy = vi
			.spyOn( HTMLFormElement.prototype, 'submit' )
			.mockImplementation( () => {} );

		window.sessionStorage.setItem( 'login_redirect_to', CONNECTOR_REDIRECT );
		mockFetch.mockImplementation( async ( url ) => {
			if ( url.includes( 'action=exchange-social-auth-code' ) ) {
				return {
					ok: true,
					json: async () => ( { success: true, data: { access_token: GRANT } } ),
				};
			}
			return errorResponse( 400, {
				errors: [ { code: 'unknown_user', message: 'User not found' } ],
			} );
		} );

		let resolveSignup;
		mockWpcomPost.mockImplementation(
			() =>
				new Promise( ( resolve ) => {
					resolveSignup = resolve;
				} )
		);

		const query = { service: 'claude', code: 'HC', state: 'SS' };
		const store = createTestStore( {
			route: {
				path: { current: '/log-in/claude/callback' },
				query: { current: query, initial: query },
			},
		} );

		const { container } = renderWithProvider(
			<>
				<ErrorNotice />
				<LoginForm socialService="claude" locale="en" onSuccess={ vi.fn() } />
			</>,
			{ store }
		);

		await screen.findByText( /By continuing with any of the options below/i );
		const continueButton = screen.getByRole( 'button', { name: 'Continue' } );
		expect( screen.queryByText( /sign up for a new account/i ) ).not.toBeInTheDocument();
		expect( document.querySelector( '#usernameOrEmail' ) ).not.toBeInTheDocument();

		await userEvent.click( continueButton );
		expect( continueButton ).toBeDisabled();
		await userEvent.click( continueButton );

		expect( mockWpcomPost ).toHaveBeenCalledTimes( 1 );
		expect( mockWpcomPost ).toHaveBeenCalledWith( '/users/social/new', {
			service: 'claude',
			access_token: GRANT,
			signup_flow_name: 'account',
			tos: getToSAcceptancePayload(),
			client_id: config( 'wpcom_signup_id' ),
			client_secret: config( 'wpcom_signup_key' ),
			locale: 'en',
		} );

		resolveSignup( { username: 'newclaudeuser', bearer_token: 'NEW-BEARER-TOKEN' } );

		await waitFor( () => {
			const form = container.querySelector( 'form[action="https://wordpress.com/wp-login.php"]' );
			expect( form ).toBeInTheDocument();
			expect( form.querySelector( 'input[name="authorization"]' ) ).toHaveValue(
				'Bearer NEW-BEARER-TOKEN'
			);
			expect( form.querySelector( 'input[name="log"]' ) ).toHaveValue( 'newclaudeuser' );
			expect( form.querySelector( 'input[name="redirect_to"]' ) ).toHaveValue( CONNECTOR_REDIRECT );
		} );

		expect( submitSpy ).toHaveBeenCalledTimes( 1 );
		expect( window.sessionStorage.getItem( 'login_redirect_to' ) ).toBeNull();
		expect( window.sessionStorage.getItem( CLAUDE_CONNECTOR_REDIRECT_KEY ) ).toBeNull();
		assertGrantNotStoredOrInLocation();
	} );

	test( 'returns to stored redirect_to and clears key when /users/social/new fails', async () => {
		const { hrefWrites } = stubTrackedLocation(
			'https://wordpress.com/log-in/claude/callback?service=claude&code=HC&state=SS'
		);
		window.sessionStorage.setItem( 'login_redirect_to', CONNECTOR_REDIRECT );
		mockFetch.mockImplementation( async ( url ) => {
			if ( url.includes( 'action=exchange-social-auth-code' ) ) {
				return {
					ok: true,
					json: async () => ( { success: true, data: { access_token: GRANT } } ),
				};
			}
			return errorResponse( 400, {
				errors: [ { code: 'unknown_user', message: 'User not found' } ],
			} );
		} );
		mockWpcomPost.mockRejectedValueOnce( new Error( 'Signup failed' ) );

		const query = { service: 'claude', code: 'HC', state: 'SS' };
		const store = createTestStore( {
			route: {
				path: { current: '/log-in/claude/callback' },
				query: { current: query, initial: query },
			},
		} );

		renderWithProvider( <LoginForm socialService="claude" locale="en" onSuccess={ vi.fn() } />, {
			store,
		} );

		await screen.findByText( /By continuing with any of the options below/i );
		const continueButton = screen.getByRole( 'button', { name: 'Continue' } );
		await userEvent.click( continueButton );

		await waitFor( () => expect( hrefWrites ).toEqual( [ CONNECTOR_REDIRECT ] ) );
		expect( window.sessionStorage.getItem( 'login_redirect_to' ) ).toBeNull();
		expect( window.sessionStorage.getItem( CLAUDE_CONNECTOR_REDIRECT_KEY ) ).toBeNull();
		assertGrantNotStoredOrInLocation();
	} );

	test( 'preserves redirect_to through DOTCOM-20067 user_exists password login and connectSocialUser', async () => {
		stubTrackedLocation(
			'https://wordpress.com/log-in/claude/callback?service=claude&code=HC&state=SS'
		);
		window.sessionStorage.setItem( 'login_redirect_to', CONNECTOR_REDIRECT );

		mockFetch.mockImplementation( async ( url ) => {
			if ( url.includes( 'action=exchange-social-auth-code' ) ) {
				return {
					ok: true,
					json: async () => ( { success: true, data: { access_token: GRANT } } ),
				};
			}
			if ( url.includes( 'action=social-login-endpoint' ) ) {
				return errorResponse( 409, {
					email: 'existing@example.com',
					errors: [ { code: 'user_exists', message: 'User already exists' } ],
				} );
			}
			if ( url.includes( 'action=login-endpoint' ) ) {
				return {
					ok: true,
					json: async () => ( {
						success: true,
						data: { redirect_to: CONNECTOR_REDIRECT },
					} ),
				};
			}
			return {
				ok: true,
				json: async () => ( { success: true, data: { type: 'regular' } } ),
			};
		} );

		mockWpcomPost.mockImplementation( async ( path ) => {
			if ( path === '/me/social-login/connect' ) {
				return { redirect_to: CONNECTOR_REDIRECT };
			}
			return {};
		} );

		const query = { service: 'claude', code: 'HC', state: 'SS' };
		const store = createTestStore( {
			login: { authAccountType: 'regular' },
			route: {
				path: { current: '/log-in/claude/callback' },
				query: { current: query, initial: query },
			},
		} );
		const onLoginSuccess = vi.fn();

		const { unmount } = renderWithProvider(
			<LoginForm socialService="claude" onSuccess={ onLoginSuccess } />,
			{ store }
		);

		await waitFor( () =>
			expect( screen.getByText( /already a WordPress\.com account for/i ) ).toBeVisible()
		);
		expect( window.sessionStorage.getItem( CLAUDE_CONNECTOR_REDIRECT_KEY ) ).toBe(
			CONNECTOR_REDIRECT
		);

		act( () => {
			store.dispatch( {
				type: LOGIN_AUTH_ACCOUNT_TYPE_REQUEST_SUCCESS,
				data: { type: 'regular' },
			} );
		} );

		await waitFor( () => expect( screen.getByLabelText( /^password$/i ) ).toBeEnabled() );
		await userEvent.type( screen.getByLabelText( /^password$/i ), 'secret-password' );
		await userEvent.click( screen.getByRole( 'button', { name: /^Log in$/ } ) );

		await waitFor( () => expect( onLoginSuccess ).toHaveBeenCalledWith( CONNECTOR_REDIRECT ) );

		const passwordLoginCalls = mockFetch.mock.calls.filter( ( [ url ] ) =>
			url.includes( 'action=login-endpoint' )
		);
		expect( passwordLoginCalls ).toHaveLength( 1 );
		const passwordLoginBody = new URLSearchParams( passwordLoginCalls[ 0 ][ 1 ].body );
		expect( passwordLoginBody.get( 'redirect_to' ) ).toBe( CONNECTOR_REDIRECT );

		unmount();

		const onConnectSuccess = vi.fn();
		renderWithProvider( <SocialConnectPrompt onSuccess={ onConnectSuccess } />, { store } );

		await userEvent.click( screen.getByRole( 'button', { name: 'Connect' } ) );
		await waitFor( () => expect( onConnectSuccess ).toHaveBeenCalledTimes( 1 ) );

		expect( mockWpcomPost ).toHaveBeenCalledWith(
			'/me/social-login/connect',
			expect.objectContaining( {
				service: 'claude',
				access_token: GRANT,
				redirect_to: CONNECTOR_REDIRECT,
			} )
		);
		expect( getRedirectToSanitized( store.getState() ) ).toBe( CONNECTOR_REDIRECT );
		expect( window.sessionStorage.getItem( CLAUDE_CONNECTOR_REDIRECT_KEY ) ).toBeNull();
	} );

	test( 'falls back to stored connector redirect_to in SocialConnectPrompt when sanitized redirect is absent', async () => {
		window.sessionStorage.setItem( CLAUDE_CONNECTOR_REDIRECT_KEY, CONNECTOR_REDIRECT );
		mockWpcomPost.mockImplementation( async ( path ) =>
			path === '/me/social-login/connect' ? { redirect_to: CONNECTOR_REDIRECT } : {}
		);

		const store = createTestStore( {
			login: {
				redirectTo: { original: null, sanitized: null },
				socialAccountLink: {
					isLinking: true,
					email: 'existing@example.com',
					authInfo: { service: 'claude', access_token: GRANT },
				},
			},
		} );
		const onConnectSuccess = vi.fn();

		renderWithProvider( <SocialConnectPrompt onSuccess={ onConnectSuccess } />, { store } );

		await userEvent.click( screen.getByRole( 'button', { name: 'Connect' } ) );
		await waitFor( () => expect( onConnectSuccess ).toHaveBeenCalledTimes( 1 ) );

		expect( mockWpcomPost ).toHaveBeenCalledWith(
			'/me/social-login/connect',
			expect.objectContaining( {
				service: 'claude',
				access_token: GRANT,
				redirect_to: CONNECTOR_REDIRECT,
			} )
		);
		expect( window.sessionStorage.getItem( CLAUDE_CONNECTOR_REDIRECT_KEY ) ).toBeNull();
	} );

	test( 'passes authorize redirect_to to loginSocialUser and keeps sanitized redirect on DOTCOM-20068 2FA response', async () => {
		stubTrackedLocation(
			'https://wordpress.com/log-in/claude/callback?service=claude&code=HC&state=SS'
		);
		window.sessionStorage.setItem( 'login_redirect_to', CONNECTOR_REDIRECT );

		mockFetch.mockImplementation( async ( url ) => {
			if ( url.includes( 'action=exchange-social-auth-code' ) ) {
				return {
					ok: true,
					json: async () => ( { success: true, data: { access_token: GRANT } } ),
				};
			}
			return {
				ok: true,
				json: async () => ( {
					success: true,
					data: {
						redirect_to: CONNECTOR_REDIRECT,
						user_id: 42,
						two_step_supported_auth_types: [ 'authenticator' ],
						two_step_nonce_authenticator: 'nonce-abc',
					},
				} ),
			};
		} );

		const query = { service: 'claude', code: 'HC', state: 'SS' };
		const store = createTestStore( {
			route: {
				path: { current: '/log-in/claude/callback' },
				query: { current: query, initial: query },
			},
		} );
		const onSuccess = vi.fn();

		renderWithProvider( <LoginForm socialService="claude" onSuccess={ onSuccess } />, { store } );

		await waitFor( () => expect( onSuccess ).toHaveBeenCalledTimes( 1 ) );

		const socialLoginCalls = mockFetch.mock.calls.filter( ( [ url ] ) =>
			url.includes( 'action=social-login-endpoint' )
		);
		expect( socialLoginCalls ).toHaveLength( 1 );
		const socialLoginBody = new URLSearchParams( socialLoginCalls[ 0 ][ 1 ].body );
		expect( socialLoginBody.get( 'redirect_to' ) ).toBe( CONNECTOR_REDIRECT );
		expect( isTwoFactorEnabled( store.getState() ) ).toBe( true );
		expect( getRedirectToSanitized( store.getState() ) ).toBe( CONNECTOR_REDIRECT );
	} );
} );
