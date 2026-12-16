/**
 * @vitest-environment jsdom
 */
import { getTracksAnonymousUserId } from '@automattic/calypso-analytics';
import config from '@automattic/calypso-config';
import { browserLocation } from '@automattic/calypso-url';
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
import { ClaudeSocialButton } from 'calypso/components/social-buttons';
import getToSAcceptancePayload from 'calypso/lib/tos-acceptance-tracking';
import {
	LOGIN_AUTH_ACCOUNT_TYPE_REQUEST_SUCCESS,
	LOGIN_EMAIL_SEND,
	MAGIC_LOGIN_REQUEST_LOGIN_EMAIL_FETCH,
	MAGIC_LOGIN_REQUEST_LOGIN_EMAIL_SUCCESS,
} from 'calypso/state/action-types';
import loginReducer from 'calypso/state/login/reducer';
import { getRedirectToSanitized, isTwoFactorEnabled } from 'calypso/state/login/selectors';
import noticesReducer from 'calypso/state/notices/reducer';
import initialReducer from 'calypso/state/reducer';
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
	'https://public-api.wordpress.com/oauth2-1/authorize?client_id=99&idp_hint=claude&redirect_uri=https%3A%2F%2Fclaude.ai%2Fapi%2Fmcp%2Fauth_callback&response_type=code&state=oauth-state';
const LOOKALIKE_REDIRECT =
	'https://public-api.wordpress.com.evil.test/oauth2-1/authorize?idp_hint=claude&redirect_uri=https%3A%2F%2Fclaude.ai%2Fapi%2Fmcp%2Fauth_callback';
const GRANT = 'SECRET-CLAUDE-GRANT-MARKER';

function stubTrackedLocation( initialHref = 'https://wordpress.com/log-in' ) {
	jsdom.reconfigure( { url: initialHref } );
	const hrefWrites = [];
	const replaceCalls = [];
	vi.spyOn( browserLocation, 'assign' ).mockImplementation( ( url ) => hrefWrites.push( url ) );
	vi.spyOn( browserLocation, 'replace' ).mockImplementation( ( url ) => replaceCalls.push( url ) );
	return { hrefWrites, replaceCalls };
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
	const navigations = [ browserLocation.assign.mock.calls, browserLocation.replace.mock.calls ];
	expect( JSON.stringify( navigations ) ).not.toContain( GRANT );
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
		mockRecordRegistration.mockReset();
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
		jsdom.reconfigure( { url: 'https://example.com/' } );
		vi.restoreAllMocks();
	} );

	test( 'auto-starts Claude on /log-in with a matching redirect_to, showing only a loader and matching the click URL', async () => {
		const clickLocation = stubTrackedLocation( 'https://wordpress.com/log-in' );
		const clickStore = createTestStore( {
			route: {
				path: { current: '/log-in' },
				query: { current: { signin_claude: '1' }, initial: {} },
			},
		} );
		const { unmount } = renderWithProvider( <LoginForm onSuccess={ vi.fn() } />, {
			store: clickStore,
		} );
		await userEvent.click( screen.getByRole( 'button', { name: 'Continue with Claude' } ) );
		expect( clickLocation.hrefWrites ).toHaveLength( 1 );
		const clickUrl = clickLocation.hrefWrites[ 0 ];
		unmount();
		window.sessionStorage.clear();
		resetClaudeConnectorAutoStart();

		const { hrefWrites, replaceCalls } = stubTrackedLocation(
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
		expect( screen.queryByText( /By continuing with any of the options/ ) ).not.toBeInTheDocument();
		expect( window.sessionStorage.getItem( 'login_redirect_to' ) ).toBe( CONNECTOR_REDIRECT );
		expect( window.sessionStorage.getItem( 'signup_redirect_to' ) ).toBeNull();
		expect( replaceCalls ).toEqual( [ clickUrl ] );
		expect( hrefWrites ).toEqual( [] );
	} );

	test( 'auto-starts at most once per page load across re-render and unmount/remount', () => {
		const { hrefWrites, replaceCalls } = stubTrackedLocation(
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
		expect( replaceCalls ).toHaveLength( 1 );
		expect( hrefWrites ).toEqual( [] );

		rerender( <LoginForm isSocialFirst onSuccess={ vi.fn() } /> );
		expect( replaceCalls ).toHaveLength( 1 );

		unmount();

		const store2 = createTestStore( initialState );
		renderWithProvider( <LoginForm onSuccess={ vi.fn() } />, { store: store2 } );
		expect( replaceCalls ).toHaveLength( 1 );
	} );

	test( 'resets the once-per-page auto-start guard on bfcache pageshow (persisted=true) and not on persisted=false', () => {
		const { replaceCalls } = stubTrackedLocation(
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
		expect( replaceCalls ).toHaveLength( 1 );

		act( () => {
			window.dispatchEvent( Object.assign( new Event( 'pageshow' ), { persisted: false } ) );
		} );
		expect( replaceCalls ).toHaveLength( 1 );

		act( () => {
			window.dispatchEvent( Object.assign( new Event( 'pageshow' ), { persisted: true } ) );
		} );
		expect( replaceCalls ).toHaveLength( 2 );
		expect( replaceCalls[ 1 ] ).toBe( replaceCalls[ 0 ] );
	} );

	test( 'leaves /log-in unchanged when sign-in-with-claude is off', () => {
		mockFlags.claude = false;
		const { hrefWrites, replaceCalls } = stubTrackedLocation(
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
		expect( replaceCalls ).toEqual( [] );
		expect( window.sessionStorage.length ).toBe( 0 );
	} );

	test( 'leaves /log-in unchanged when redirect_to is a lookalike URL with the flag on', () => {
		const { hrefWrites, replaceCalls } = stubTrackedLocation(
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
		expect( replaceCalls ).toEqual( [] );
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

	test( 'shows both choices for unknown_user, submits /users/social/new once, and renders WpcomLoginForm without leaking the grant', async () => {
		stubTrackedLocation(
			'https://wordpress.com/log-in/claude/callback?service=claude&code=HC&state=SS'
		);
		const submitSpy = vi
			.spyOn( HTMLFormElement.prototype, 'submit' )
			.mockImplementation( () => {} );

		window.sessionStorage.setItem( 'login_redirect_to', CONNECTOR_REDIRECT );
		window.sessionStorage.setItem( 'signup_email_tracking_consent', 'false' );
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

		const createButton = await screen.findByRole( 'button', { name: 'Create an account' } );
		expect( screen.queryByText( /sign up for a new account/i ) ).not.toBeInTheDocument();
		expect( document.querySelector( '#usernameOrEmail' ) ).not.toBeInTheDocument();

		await userEvent.click( createButton );
		expect( createButton ).toBeDisabled();
		await userEvent.click( createButton );

		expect( mockWpcomPost ).toHaveBeenCalledTimes( 1 );
		expect( mockWpcomPost ).toHaveBeenCalledWith( '/users/social/new', {
			service: 'claude',
			access_token: GRANT,
			signup_flow_name: 'account',
			tos: getToSAcceptancePayload(),
			client_id: config( 'wpcom_signup_id' ),
			client_secret: config( 'wpcom_signup_key' ),
			locale: 'en',
			anon_id: getTracksAnonymousUserId(),
			email_tracking: false,
		} );

		resolveSignup( {
			username: 'newclaudeuser',
			bearer_token: 'NEW-BEARER-TOKEN',
			user_id: 777,
			email: 'new@example.com',
			created_account: true,
		} );

		await waitFor( () => {
			const form = container.querySelector( 'form[action="https://wordpress.com/wp-login.php"]' );
			expect( form ).toBeInTheDocument();
			expect( form.querySelector( 'input[name="authorization"]' ) ).toHaveValue(
				'Bearer NEW-BEARER-TOKEN'
			);
			expect( form.querySelector( 'input[name="log"]' ) ).toHaveValue( 'newclaudeuser' );
			expect( form.querySelector( 'input[name="redirect_to"]' ) ).toHaveValue( CONNECTOR_REDIRECT );
			expect( submitSpy ).toHaveBeenCalledTimes( 1 );
		} );

		expect( mockRecordRegistration ).toHaveBeenCalledTimes( 1 );
		expect( mockRecordRegistration ).toHaveBeenCalledWith( {
			userData: {
				ID: 777,
				username: 'newclaudeuser',
				email: 'new@example.com',
			},
			flow: 'account',
			type: 'social',
		} );
		expect( JSON.stringify( mockRecordRegistration.mock.calls ) ).not.toContain( GRANT );
		expect( window.sessionStorage.getItem( 'signup_email_tracking_consent' ) ).toBeNull();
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
		window.sessionStorage.setItem( 'signup_email_tracking_consent', 'false' );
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

		const createButton = await screen.findByRole( 'button', { name: 'Create an account' } );
		await userEvent.click( createButton );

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

		await screen.findByRole( 'button', { name: 'Email me a code' } );
		expect( window.sessionStorage.getItem( CLAUDE_CONNECTOR_REDIRECT_KEY ) ).toBe(
			CONNECTOR_REDIRECT
		);

		act( () => {
			store.dispatch( {
				type: LOGIN_AUTH_ACCOUNT_TYPE_REQUEST_SUCCESS,
				data: { type: 'regular' },
			} );
		} );

		await userEvent.click( screen.getByRole( 'button', { name: 'Use your password instead' } ) );
		await waitFor( () => expect( screen.getByLabelText( /^password$/i ) ).toBeEnabled() );
		await userEvent.type( screen.getByLabelText( /^password$/i ), 'secret-password' );
		await userEvent.click( screen.getByRole( 'button', { name: 'Log in and connect Claude' } ) );

		await waitFor( () => expect( onLoginSuccess ).toHaveBeenCalledWith( CONNECTOR_REDIRECT ) );

		const passwordLoginCalls = mockFetch.mock.calls.filter( ( [ url ] ) =>
			url.includes( 'action=login-endpoint' )
		);
		expect( passwordLoginCalls ).toHaveLength( 1 );
		const passwordLoginBody = new URLSearchParams( passwordLoginCalls[ 0 ][ 1 ].body );
		expect( passwordLoginBody.get( 'username' ) ).toBe( 'existing@example.com' );
		expect( passwordLoginBody.get( 'redirect_to' ) ).toBe( CONNECTOR_REDIRECT );

		unmount();

		// The password proved ownership, so the connect step links without a second click.
		const onConnectSuccess = vi.fn();
		renderWithProvider( <SocialConnectPrompt onSuccess={ onConnectSuccess } />, { store } );

		await waitFor( () => expect( onConnectSuccess ).toHaveBeenCalledTimes( 1 ) );
		expect( screen.queryByRole( 'button', { name: 'Connect' } ) ).not.toBeInTheDocument();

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

	test( 'ignores and clears leftover connector keys when signup_redirect_to is set for a WPCC signup', async () => {
		const signupTarget = 'https://public-api.wordpress.com/oauth2/authorize?client_id=50916';
		stubTrackedLocation(
			'https://wordpress.com/log-in/claude/callback?service=claude&code=HC&state=SS'
		);
		window.sessionStorage.setItem( CLAUDE_CONNECTOR_REDIRECT_KEY, CONNECTOR_REDIRECT );
		window.sessionStorage.setItem( 'login_redirect_to', CONNECTOR_REDIRECT );
		window.sessionStorage.setItem( 'signup_redirect_to', signupTarget );

		mockFetch.mockImplementation( async ( url ) => {
			if ( url.includes( 'action=exchange-social-auth-code' ) ) {
				return {
					ok: true,
					json: async () => ( { success: true, data: { access_token: GRANT } } ),
				};
			}
			return {
				ok: true,
				json: async () => ( { success: true, data: { redirect_to: signupTarget } } ),
			};
		} );

		const query = { service: 'claude', code: 'HC', state: 'SS' };
		const store = createTestStore( {
			login: { redirectTo: { original: null } },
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
		expect( socialLoginBody.get( 'redirect_to' ) ).toBe( '' );
		expect( window.sessionStorage.getItem( 'signup_redirect_to' ) ).toBe( signupTarget );
		expect( window.sessionStorage.getItem( CLAUDE_CONNECTOR_REDIRECT_KEY ) ).toBeNull();
		expect( window.sessionStorage.getItem( 'login_redirect_to' ) ).toBeNull();
	} );

	test( 'clears leftover connector keys when starting a non-connector Claude login or signup flow', async () => {
		stubTrackedLocation( 'https://wordpress.com/log-in' );
		window.sessionStorage.setItem( CLAUDE_CONNECTOR_REDIRECT_KEY, CONNECTOR_REDIRECT );
		window.sessionStorage.setItem( 'login_redirect_to', CONNECTOR_REDIRECT );
		const loginStore = createTestStore( {
			login: { redirectTo: { original: null } },
			route: {
				path: { current: '/log-in' },
				query: { current: { signin_claude: '1' }, initial: {} },
			},
		} );

		const { unmount } = renderWithProvider( <LoginForm onSuccess={ vi.fn() } />, {
			store: loginStore,
		} );
		await userEvent.click( screen.getByRole( 'button', { name: 'Continue with Claude' } ) );
		expect( window.sessionStorage.getItem( CLAUDE_CONNECTOR_REDIRECT_KEY ) ).toBeNull();
		expect( window.sessionStorage.getItem( 'login_redirect_to' ) ).toBeNull();
		unmount();

		window.sessionStorage.setItem( CLAUDE_CONNECTOR_REDIRECT_KEY, CONNECTOR_REDIRECT );
		window.sessionStorage.setItem( 'login_redirect_to', CONNECTOR_REDIRECT );
		const signupStore = createTestStore( {
			route: { path: { current: '/start/account' }, query: { current: {}, initial: {} } },
		} );
		renderWithProvider( <ClaudeSocialButton isLogin={ false } responseHandler={ vi.fn() } />, {
			store: signupStore,
		} );
		await userEvent.click( screen.getByRole( 'button', { name: 'Continue with Claude' } ) );
		expect( window.sessionStorage.getItem( CLAUDE_CONNECTOR_REDIRECT_KEY ) ).toBeNull();
		expect( window.sessionStorage.getItem( 'login_redirect_to' ) ).toBeNull();
	} );
} );

describe( 'Focused Claude account link', () => {
	const LINK_EMAIL = 'existing@example.com';
	const originalFetch = window.fetch;
	const originalScrollTo = window.scrollTo;
	const mockFetch = vi.fn();

	beforeAll( () => {
		config.disable( 'blackbox' );
	} );

	beforeEach( () => {
		mockFlags.claude = true;
		window.fetch = mockFetch;
		window.scrollTo = vi.fn();
		mockFetch.mockReset();
		mockWpcomPost.mockReset();
		window.sessionStorage.clear();
		// Saved when the connector auto-started the Claude login, before the callback page.
		window.sessionStorage.setItem( CLAUDE_CONNECTOR_REDIRECT_KEY, CONNECTOR_REDIRECT );
	} );

	afterEach( () => {
		window.fetch = originalFetch;
		window.scrollTo = originalScrollTo;
		window.sessionStorage.clear();
		jsdom.reconfigure( { url: 'https://example.com/' } );
		vi.restoreAllMocks();
	} );

	// The state the callback page reaches when the Claude email belongs to an unlinked account.
	function createLinkingStore( { service = 'claude', accountType = 'regular' } = {} ) {
		const actions = [];
		const recordActions = () => ( next ) => ( action ) => {
			if ( action && typeof action === 'object' ) {
				actions.push( action );
			}
			return next( action );
		};
		const reducer = initialReducer
			.addReducer( [ 'login' ], loginReducer )
			.addReducer( [ 'route' ], routeReducer )
			.addReducer( [ 'notices' ], noticesReducer );
		const query = { service };
		const store = createStore(
			reducer,
			{
				login: {
					authAccountType: accountType,
					socialAccountLink: {
						isLinking: true,
						email: LINK_EMAIL,
						authInfo: { service, access_token: GRANT },
					},
				},
				route: {
					path: { current: `/log-in/${ service }/callback` },
					query: { current: query, initial: query },
				},
			},
			applyMiddleware( thunk, recordActions )
		);
		return { store, actions };
	}

	function respondToCodeLogin( data ) {
		mockFetch.mockImplementation( async ( url ) => {
			if ( url.includes( 'action=magic-login' ) ) {
				return { ok: true, json: async () => ( { success: true, data } ) };
			}
			return errorResponse( 500, { errors: [ { code: 'unexpected', message: url } ] } );
		} );
	}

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

	// Catches a Claude link falling back to the generic login page with every social button.
	test( 'shows only the confirm screen for a Claude link', () => {
		const { store } = createLinkingStore();

		renderWithProvider( <LoginForm onSuccess={ vi.fn() } />, { store } );

		expect( screen.getByRole( 'button', { name: 'Email me a code' } ) ).toBeVisible();
		expect( screen.getByRole( 'button', { name: 'Use your password instead' } ) ).toBeVisible();
		expect( screen.getByRole( 'button', { name: 'Use a different account' } ) ).toBeVisible();
		const email = screen.getByLabelText( 'Email address' );
		expect( email ).toHaveValue( LINK_EMAIL );
		expect( email ).toHaveAttribute( 'readonly' );
		// Other logins can prove ownership too, but never Claude itself. (Apple sits behind its
		// own flag, which the test config leaves off.)
		expect( screen.getByText( 'Or confirm with' ) ).toBeVisible();
		expect(
			Array.from( document.querySelectorAll( 'button[data-social-service]' ) ).map(
				( button ) => button.dataset.socialService
			)
		).toEqual( [ 'google', 'github' ] );
		expect( screen.queryByRole( 'link', { name: /login link/ } ) ).not.toBeInTheDocument();
		expect( screen.queryByText( /By continuing with any of the options/ ) ).not.toBeInTheDocument();
		expect( screen.queryByText( /already a WordPress\.com account for/ ) ).not.toBeInTheDocument();
	} );

	// Catches the focused screen leaking into Google, Apple or GitHub links.
	test( 'keeps the generic login and its notice for a Google link', () => {
		const { store } = createLinkingStore( { service: 'google' } );

		renderWithProvider( <LoginForm onSuccess={ vi.fn() } />, { store } );

		expect( screen.getByText( /already a WordPress\.com account for/ ) ).toBeVisible();
		expect( screen.queryByRole( 'button', { name: 'Email me a code' } ) ).not.toBeInTheDocument();
	} );

	// Catches a password option for an account that has no password.
	test( 'offers no password for a passwordless account', () => {
		const { store } = createLinkingStore( { accountType: 'passwordless' } );

		renderWithProvider( <LoginForm onSuccess={ vi.fn() } />, { store } );

		expect( screen.getByRole( 'button', { name: 'Email me a code' } ) ).toBeVisible();
		expect(
			screen.queryByRole( 'button', { name: 'Use your password instead' } )
		).not.toBeInTheDocument();
	} );

	// Catches a magic link, which leaves the app and drops the pending link, in place of a code.
	test( 'emails a login code to the linked address with the connector redirect', async () => {
		const { store, actions } = createLinkingStore();

		renderWithProvider( <LoginForm onSuccess={ vi.fn() } />, { store } );
		await userEvent.click( screen.getByRole( 'button', { name: 'Email me a code' } ) );

		const sends = actions.filter( ( action ) => action.type === LOGIN_EMAIL_SEND );
		expect( sends ).toEqual( [
			expect.objectContaining( {
				email: LINK_EMAIL,
				tokenType: 'code',
				redirect_to: CONNECTOR_REDIRECT,
				requestLoginEmailFormFlow: true,
			} ),
		] );
	} );

	// Catches a resend counting as a first send, and switching back to the code going unrecorded.
	test( 'records each step of asking for a code', async () => {
		const { store, actions } = createLinkingStore();

		renderWithProvider( <LoginForm onSuccess={ vi.fn() } />, { store } );
		await userEvent.click( screen.getByRole( 'button', { name: 'Use your password instead' } ) );
		await userEvent.click( screen.getByRole( 'button', { name: 'Email me a code instead' } ) );
		await userEvent.click( screen.getByRole( 'button', { name: 'Email me a code' } ) );
		act( () => {
			store.dispatch( {
				type: MAGIC_LOGIN_REQUEST_LOGIN_EMAIL_SUCCESS,
				response: { public_token: 'public-token' },
			} );
		} );
		await userEvent.click( await screen.findByRole( 'button', { name: 'resend the email' } ) );

		const events = actions
			.flatMap( ( action ) => action.meta?.analytics ?? [] )
			.map( ( { payload } ) => [ payload.name, payload.properties ] )
			.filter( ( [ name ] ) => name?.startsWith( 'calypso_login_social_link_' ) );
		expect( events ).toEqual( [
			[ 'calypso_login_social_link_use_password', { social_account_type: 'claude' } ],
			[ 'calypso_login_social_link_use_code', { social_account_type: 'claude' } ],
			[
				'calypso_login_social_link_send_code',
				{ social_account_type: 'claude', origin: 'social-link', is_resend: false },
			],
			[
				'calypso_login_social_link_send_code',
				{ social_account_type: 'claude', origin: 'social-link', is_resend: true },
			],
		] );
	} );

	// Catches VerifyLoginCode navigating to redirect_to, which skips connectSocialUser and ends the
	// link, instead of handing off to the connect step.
	test( 'connects Claude after a verified code, before the browser leaves', async () => {
		const { hrefWrites } = stubTrackedLocation(
			'https://wordpress.com/log-in/claude/callback?service=claude'
		);
		respondToCodeLogin( { redirect_to: CONNECTOR_REDIRECT } );
		mockWpcomPost.mockImplementation( async ( path ) =>
			path === '/me/social-login/connect' ? { redirect_to: CONNECTOR_REDIRECT } : {}
		);
		const { store } = createLinkingStore();
		const onLoginSuccess = vi.fn();

		const { unmount } = renderWithProvider( <LoginForm onSuccess={ onLoginSuccess } />, {
			store,
		} );
		await requestAndEnterCode( store );

		await waitFor( () => expect( onLoginSuccess ).toHaveBeenCalledWith( CONNECTOR_REDIRECT ) );
		expect( hrefWrites ).toEqual( [] );
		expect( store.getState().login.socialAccountLink.isLinking ).toBe( true );
		const codeLogins = mockFetch.mock.calls.filter( ( [ url ] ) =>
			url.includes( 'action=magic-login' )
		);
		expect( codeLogins ).toHaveLength( 1 );
		const codeLoginBody = new URLSearchParams( codeLogins[ 0 ][ 1 ].body );
		expect( codeLoginBody.get( 'redirect_to' ) ).toBe( CONNECTOR_REDIRECT );

		unmount();

		// The login block's success handler opens the connect step, which links without a click.
		const onConnectSuccess = vi.fn();
		renderWithProvider( <SocialConnectPrompt onSuccess={ onConnectSuccess } />, { store } );

		await waitFor( () => expect( onConnectSuccess ).toHaveBeenCalledTimes( 1 ) );
		const connectCall = mockWpcomPost.mock.calls.findIndex(
			( [ path ] ) => path === '/me/social-login/connect'
		);
		expect( connectCall ).toBeGreaterThanOrEqual( 0 );
		expect( mockWpcomPost.mock.calls[ connectCall ][ 1 ] ).toEqual(
			expect.objectContaining( {
				service: 'claude',
				access_token: GRANT,
				redirect_to: CONNECTOR_REDIRECT,
			} )
		);
		expect( mockWpcomPost.mock.invocationCallOrder[ connectCall ] ).toBeLessThan(
			onConnectSuccess.mock.invocationCallOrder[ 0 ]
		);
		expect( getRedirectToSanitized( store.getState() ) ).toBe( CONNECTOR_REDIRECT );
		expect( window.sessionStorage.getItem( CLAUDE_CONNECTOR_REDIRECT_KEY ) ).toBeNull();
	} );

	// Catches a code login skipping the second factor, or ending the link before it.
	test( 'leaves a two-step account to its second factor with the link intact', async () => {
		const { hrefWrites } = stubTrackedLocation(
			'https://wordpress.com/log-in/claude/callback?service=claude'
		);
		respondToCodeLogin( {
			redirect_to: CONNECTOR_REDIRECT,
			user_id: 42,
			two_step_notification_sent: 'none',
			two_step_supported_auth_types: [ 'authenticator' ],
			two_step_nonce_authenticator: 'nonce-abc',
		} );
		const { store } = createLinkingStore();
		const onLoginSuccess = vi.fn();

		renderWithProvider( <LoginForm onSuccess={ onLoginSuccess } />, { store } );
		await requestAndEnterCode( store );

		// The login block routes a two-step account to its second factor, then to the connect step.
		await waitFor( () => expect( onLoginSuccess ).toHaveBeenCalledTimes( 1 ) );
		expect( isTwoFactorEnabled( store.getState() ) ).toBe( true );
		expect( store.getState().login.socialAccountLink.isLinking ).toBe( true );
		expect( hrefWrites ).toEqual( [] );
		expect( mockWpcomPost ).not.toHaveBeenCalled();
	} );

	// Catches a wrong code being taken as a login.
	test( 'shows the code error and stays on the code step for a wrong code', async () => {
		mockFetch.mockImplementation( async () =>
			errorResponse( 400, { errors: [ { code: 'invalid_token', message: 'Bad code' } ] } )
		);
		const { store } = createLinkingStore();
		const onLoginSuccess = vi.fn();

		renderWithProvider( <LoginForm onSuccess={ onLoginSuccess } />, { store } );
		await requestAndEnterCode( store );

		expect( await screen.findByText( /that's the wrong code/ ) ).toBeVisible();
		expect( onLoginSuccess ).not.toHaveBeenCalled();
		expect( store.getState().login.socialAccountLink.isLinking ).toBe( true );
	} );

	// Catches "Use a different account" leaving the user stuck on the link screen.
	test( 'cancels the link and shows the normal login on "Use a different account"', async () => {
		const { store } = createLinkingStore();

		renderWithProvider( <LoginForm onSuccess={ vi.fn() } />, { store } );
		await userEvent.click( screen.getByRole( 'button', { name: 'Use a different account' } ) );

		expect( store.getState().login.socialAccountLink.isLinking ).toBe( false );
		expect( screen.queryByRole( 'button', { name: 'Email me a code' } ) ).not.toBeInTheDocument();
		expect( screen.getByLabelText( /username/i ) ).toHaveValue( '' );
	} );

	// Catches the automatic connect spreading to services that still ask before connecting.
	test( 'connects a Google link only when the user clicks Connect', async () => {
		mockWpcomPost.mockResolvedValue( {} );
		const { store } = createLinkingStore( { service: 'google' } );
		const onConnectSuccess = vi.fn();

		renderWithProvider( <SocialConnectPrompt onSuccess={ onConnectSuccess } />, { store } );

		expect( mockWpcomPost ).not.toHaveBeenCalledWith(
			'/me/social-login/connect',
			expect.anything()
		);
		await userEvent.click( screen.getByRole( 'button', { name: 'Connect' } ) );
		await waitFor( () => expect( onConnectSuccess ).toHaveBeenCalledTimes( 1 ) );
	} );

	// Catches a failed automatic connect leaving a spinner with no way forward.
	test( 'falls back to the error notice and a Connect button when the automatic connect fails', async () => {
		mockWpcomPost.mockImplementation( async ( path ) => {
			if ( path === '/me/social-login/connect' ) {
				throw { error: 'claude_grant_invalid', message: 'The Claude grant has expired.' };
			}
			return {};
		} );
		const { store, actions } = createLinkingStore();
		const onConnectSuccess = vi.fn();

		renderWithProvider(
			<>
				<ErrorNotice />
				<SocialConnectPrompt onSuccess={ onConnectSuccess } />
			</>,
			{ store }
		);

		expect( await screen.findByRole( 'button', { name: 'Connect' } ) ).toBeVisible();
		expect( screen.getByText( 'The Claude grant has expired.' ) ).toBeVisible();
		expect( screen.getByRole( 'link', { name: 'Continue' } ) ).toHaveAttribute(
			'href',
			CONNECTOR_REDIRECT
		);
		expect( onConnectSuccess ).not.toHaveBeenCalled();

		await userEvent.click( screen.getByRole( 'link', { name: 'Continue' } ) );
		await userEvent.click( screen.getByRole( 'button', { name: 'Connect' } ) );

		const clicks = actions
			.flatMap( ( action ) => action.meta?.analytics ?? [] )
			.map( ( { payload } ) => [ payload.name, payload.properties ] )
			.filter( ( [ name ] ) => name?.endsWith( '_click' ) );
		expect( clicks ).toEqual( [
			[
				'calypso_login_social_connect_error_continue_click',
				{ social_account_type: 'claude', error_code: 'claude_grant_invalid' },
			],
			[ 'calypso_login_social_connect_button_click', { social_account_type: 'claude' } ],
		] );
	} );
} );
