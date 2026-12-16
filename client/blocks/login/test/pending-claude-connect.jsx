/**
 * @vitest-environment jsdom
 */
import config from '@automattic/calypso-config';
import page from '@automattic/calypso-router';
import { browserLocation } from '@automattic/calypso-url';
import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { applyMiddleware, createStore } from 'redux';
import { thunk } from 'redux-thunk';
import { vi } from 'vitest';
import Login from 'calypso/blocks/login';
import {
	CLAUDE_CONNECTOR_REDIRECT_KEY,
	resetClaudeConnectorAutoStart,
} from 'calypso/blocks/login/utils/claude-connector';
import {
	awaitClaudeConnectReturn,
	getClaudeConnectReturn,
	isClaudeConnectAwaitingLogin,
	PENDING_CLAUDE_CONNECT_TTL_MS,
	startPendingClaudeConnect,
} from 'calypso/blocks/login/utils/pending-claude-connect';
import {
	LOGIN_AUTH_ACCOUNT_TYPE_REQUEST_SUCCESS,
	LOGIN_EMAIL_SEND,
	MAGIC_LOGIN_REQUEST_LOGIN_EMAIL_FETCH,
	MAGIC_LOGIN_REQUEST_LOGIN_EMAIL_SUCCESS,
} from 'calypso/state/action-types';
import loginReducer from 'calypso/state/login/reducer';
import noticesReducer from 'calypso/state/notices/reducer';
import initialReducer from 'calypso/state/reducer';
import routeReducer from 'calypso/state/route/reducer';
import { renderWithProvider } from 'calypso/test-helpers/testing-library';

vi.mock( '@automattic/calypso-router', () => ( { default: vi.fn() } ) );

vi.mock( '@automattic/calypso-config', async ( importOriginal ) => {
	const actual = await importOriginal();
	const isEnabled = ( flag ) =>
		[ 'sign-in-with-claude', 'login/magic-login' ].includes( flag ) || actual.isEnabled( flag );
	const mocked = Object.assign( ( key ) => actual.default( key ), actual.default, { isEnabled } );
	return { ...actual, default: mocked, isEnabled };
} );

vi.mock( 'calypso/blocks/login/utils/get-blackbox-session-id', () => ( {
	getBlackboxSessionId: vi.fn().mockResolvedValue( undefined ),
} ) );

vi.mock( 'calypso/blocks/login/blackbox-challenge' );

vi.mock( 'wpcom-proxy-request', () => ( { reloadProxy: vi.fn() } ) );

const mockWpcomPost = vi.hoisted( () => vi.fn() );
vi.mock( 'calypso/lib/wp', () => ( {
	default: { req: { post: ( ...args ) => mockWpcomPost( ...args ) } },
} ) );

const CONNECTOR_REDIRECT =
	'https://public-api.wordpress.com/oauth2-1/authorize?client_id=99&idp_hint=claude&redirect_uri=https%3A%2F%2Fclaude.ai%2Fapi%2Fmcp%2Fauth_callback&response_type=code&state=oauth-state';
const CLAUDE_START =
	'https://public-api.wordpress.com/wpcom/v2/social-oidc/claude/app-authorize?redirect_uri=https%3A%2F%2Fwordpress.com%2Flog-in%2Fclaude%2Fcallback&ux_mode=redirect';
const CLAUDE_EMAIL = 'claude-email@example.com';
const CALLBACK = '/log-in/claude/callback';
const CALLBACK_QUERY = { service: 'claude', code: 'HC', state: 'SS' };

function stubLocation( href ) {
	jsdom.reconfigure( { url: href } );
	const visits = [];
	vi.spyOn( browserLocation, 'assign' ).mockImplementation( ( url ) => visits.push( url ) );
	vi.spyOn( browserLocation, 'replace' ).mockImplementation( ( url ) => visits.push( url ) );
	return visits;
}

function createLoginStore( { path = '/log-in', query = {}, login, currentUser } = {} ) {
	const actions = [];
	const recordActions = () => ( next ) => ( action ) => {
		actions.push( action );
		return next( action );
	};
	const reducer = initialReducer
		.addReducer( [ 'login' ], loginReducer )
		.addReducer( [ 'route' ], routeReducer )
		.addReducer( [ 'notices' ], noticesReducer );
	const store = createStore(
		reducer,
		{
			...( login && { login } ),
			...( currentUser && { currentUser: { id: currentUser.ID, user: currentUser } } ),
			route: { path: { current: path }, query: { current: query, initial: query } },
		},
		applyMiddleware( thunk, recordActions )
	);
	return { store, actions };
}

const succeed = ( data ) => ( { ok: true, json: async () => ( { success: true, data } ) } );
const fail = ( status, data ) => ( {
	ok: false,
	status,
	text: async () => JSON.stringify( { success: false, data } ),
} );

/** Answers login requests by their `action`. */
function respond( answers ) {
	window.fetch = vi.fn( async ( url ) => {
		const action = new URL( url, 'https://wordpress.com' ).searchParams.get( 'action' );
		return answers[ action ] ?? fail( 500, { errors: [ { code: 'unexpected', message: url } ] } );
	} );
}

const requestsFor = ( action ) =>
	window.fetch.mock.calls.filter( ( [ url ] ) => url.includes( `action=${ action }` ) );

describe( 'Claude sign-in without a matching account', () => {
	const originalFetch = window.fetch;
	const originalScrollTo = window.scrollTo;

	// The second factor form loads on demand, which can outlast the wait for its field.
	beforeAll( async () => {
		config.disable( 'blackbox' );
		await import( 'calypso/blocks/login/two-factor-authentication/two-factor-content' );
	} );

	beforeEach( () => {
		page.mockReset();
		mockWpcomPost.mockReset();
		window.scrollTo = vi.fn();
		resetClaudeConnectorAutoStart();
	} );

	afterEach( () => {
		window.fetch = originalFetch;
		window.scrollTo = originalScrollTo;
		window.sessionStorage.clear();
		jsdom.reconfigure( { url: 'https://example.com/' } );
		vi.restoreAllMocks();
	} );

	async function arriveWithoutAccount() {
		const visits = stubLocation(
			`https://wordpress.com${ CALLBACK }?service=claude&code=HC&state=SS`
		);
		respond( {
			'exchange-social-auth-code': succeed( { access_token: 'GRANT' } ),
			'social-login-endpoint': fail( 400, {
				email: CLAUDE_EMAIL,
				errors: [ { code: 'unknown_user', message: "Hmm, we can't find an account" } ],
			} ),
		} );
		const { store } = createLoginStore( { path: CALLBACK, query: CALLBACK_QUERY } );
		const view = renderWithProvider(
			<Login socialService="claude" locale="en" footer={ <p>Footer links</p> } />,
			{ store }
		);
		await screen.findByRole( 'button', { name: 'I already have an account' } );
		return { visits, ...view };
	}

	// Catches the plain login page falling back to the "we can't find an account" dead end.
	test( 'offers both choices in place of the error, then creates the account', async () => {
		vi.spyOn( HTMLFormElement.prototype, 'submit' ).mockImplementation( () => {} );
		const { container } = await arriveWithoutAccount();

		expect( screen.queryByText( /we can't find/ ) ).not.toBeInTheDocument();
		expect( screen.queryByText( 'Footer links' ) ).not.toBeInTheDocument();
		expect( mockWpcomPost ).not.toHaveBeenCalled();

		mockWpcomPost.mockResolvedValue( { username: 'newuser', bearer_token: 'BEARER' } );
		await userEvent.click( screen.getByRole( 'button', { name: 'Create an account' } ) );

		expect( mockWpcomPost ).toHaveBeenCalledWith(
			'/users/social/new',
			expect.objectContaining( { service: 'claude', access_token: 'GRANT' } )
		);
		await waitFor( () =>
			expect( container.querySelector( 'input[name="redirect_to"]' ) ).toHaveValue(
				'https://wordpress.com/home'
			)
		);
	} );

	// Catches a failed signup leaving the person with no message or no way forward.
	test( 'keeps both choices and says why when the account can’t be created', async () => {
		const { visits } = await arriveWithoutAccount();
		mockWpcomPost.mockRejectedValue(
			Object.assign( new Error( 'Signups are closed.' ), { error: 'signup_closed' } )
		);

		await userEvent.click( screen.getByRole( 'button', { name: 'Create an account' } ) );

		expect( await screen.findByText( 'Signups are closed.' ) ).toBeVisible();
		expect( screen.getByRole( 'button', { name: 'Create an account' } ) ).toBeEnabled();
		expect( screen.getByRole( 'button', { name: 'I already have an account' } ) ).toBeEnabled();
		expect( visits ).toEqual( [] );
	} );

	// Catches the login staying on the callback page, whose URL holds a code that is already used,
	// and the connector's destination getting lost on the way.
	test( 'opens the normal login for a person who has an account', async () => {
		window.sessionStorage.setItem( CLAUDE_CONNECTOR_REDIRECT_KEY, CONNECTOR_REDIRECT );
		const { visits } = await arriveWithoutAccount();

		await userEvent.click( screen.getByRole( 'button', { name: 'I already have an account' } ) );

		expect( visits ).toHaveLength( 1 );
		const next = new URL( visits[ 0 ], 'https://wordpress.com' );
		expect( next.pathname ).toBe( '/log-in' );
		expect( next.searchParams.get( 'redirect_to' ) ).toBe( CONNECTOR_REDIRECT );
		expect( isClaudeConnectAwaitingLogin() ).toBe( true );
		expect( JSON.stringify( { ...window.sessionStorage } ) ).not.toContain( 'GRANT' );
	} );

	describe( 'logging in to the existing account', () => {
		const query = { redirect_to: CONNECTOR_REDIRECT };

		function renderPendingLogin( accountType, props = {}, loginState = {} ) {
			const visits = stubLocation( 'https://wordpress.com/log-in' );
			startPendingClaudeConnect();
			const { store, actions } = createLoginStore( {
				query,
				login: {
					authAccountType: accountType,
					redirectTo: { original: CONNECTOR_REDIRECT, sanitized: null },
					...loginState,
				},
			} );
			const view = renderWithProvider( <Login locale="en" isSocialFirst { ...props } />, {
				store,
			} );
			return { visits, store, actions, ...view };
		}

		// Catches the connector sending the person straight back to Claude instead of letting them
		// log in, and a login that ends without connecting Claude.
		test( 'goes to Claude after a password login', async () => {
			respond( { 'login-endpoint': succeed( { redirect_to: CONNECTOR_REDIRECT } ) } );
			const { visits } = renderPendingLogin( 'regular' );

			expect( visits ).toEqual( [] );

			await userEvent.type( screen.getByLabelText( /email address or username/i ), 'me' );
			await userEvent.type( screen.getByLabelText( /^password$/i ), 'secret{Enter}' );

			await waitFor( () => expect( visits ).toEqual( [ CLAUDE_START ] ) );
			expect( getClaudeConnectReturn() ).toEqual( { redirectTo: CONNECTOR_REDIRECT } );
		} );

		// Catches going to Claude before the second factor, when nobody is logged in yet.
		test( 'waits for the second factor', async () => {
			respond( {
				'login-endpoint': succeed( {
					redirect_to: CONNECTOR_REDIRECT,
					two_step_id: '7',
					two_step_supported_auth_types: [ 'authenticator' ],
					two_step_notification_sent: 'none',
					two_step_nonce_authenticator: 'NONCE',
					user_id: 7,
				} ),
				'two-step-authentication-endpoint': succeed( {} ),
			} );
			const { visits, store, unmount } = renderPendingLogin( 'regular' );
			await userEvent.type( screen.getByLabelText( /email address or username/i ), 'me' );
			await userEvent.type( screen.getByLabelText( /^password$/i ), 'secret{Enter}' );

			await waitFor( () => expect( page ).toHaveBeenCalledWith( '/log-in/authenticator' ) );
			expect( visits ).toEqual( [] );
			unmount();

			renderWithProvider( <Login locale="en" twoFactorAuthType="authenticator" />, { store } );
			await userEvent.type( await screen.findByRole( 'textbox' ), '123456{Enter}' );

			await waitFor( () => expect( visits ).toEqual( [ CLAUDE_START ] ) );
			expect( getClaudeConnectReturn() ).toEqual( { redirectTo: CONNECTOR_REDIRECT } );
		} );

		// Catches a login link, which opens in a new tab and never connects Claude, and a resend
		// recorded without the first send or the result.
		test( 'takes a code here for an account without a password', async () => {
			respond( { 'magic-login': succeed( { redirect_to: CONNECTOR_REDIRECT } ) } );
			const { visits, store, actions } = renderPendingLogin( null );

			// Emailed links and QR logins leave this tab, which would lose the pending connection.
			expect( screen.getByRole( 'button', { name: /Continue with Google/ } ) ).toBeVisible();
			expect( document.querySelector( 'a[href*="/log-in/link"]' ) ).not.toBeInTheDocument();
			expect( document.querySelector( 'a[href*="/log-in/qr"]' ) ).not.toBeInTheDocument();

			act( () => {
				store.dispatch( {
					type: LOGIN_AUTH_ACCOUNT_TYPE_REQUEST_SUCCESS,
					data: { type: 'passwordless' },
				} );
			} );
			expect( actions.filter( ( { type } ) => type === LOGIN_EMAIL_SEND ) ).toEqual( [
				expect.objectContaining( { tokenType: 'code', redirect_to: CONNECTOR_REDIRECT } ),
			] );

			// The send-login-email data layer isn't in the test store; answer it as the API does.
			act( () => {
				store.dispatch( { type: MAGIC_LOGIN_REQUEST_LOGIN_EMAIL_FETCH } );
			} );
			act( () => {
				store.dispatch( {
					type: MAGIC_LOGIN_REQUEST_LOGIN_EMAIL_SUCCESS,
					response: { public_token: 'public-token' },
				} );
			} );
			await userEvent.click( await screen.findByRole( 'button', { name: 'resend the email' } ) );
			expect( actions.filter( ( { type } ) => type === LOGIN_EMAIL_SEND ) ).toHaveLength( 2 );

			await userEvent.click( screen.getByRole( 'button', { name: 'Use a different account' } ) );
			const freshLogin = `/log-in?redirect_to=${ encodeURIComponent( CONNECTOR_REDIRECT ) }`;
			expect( visits ).toEqual( [ freshLogin ] );

			await userEvent.click( await screen.findByLabelText( 'Verification code character 1 of 6' ) );
			await userEvent.keyboard( '123456' );
			await userEvent.click( screen.getByRole( 'button', { name: 'Verify code' } ) );

			await waitFor( () => expect( visits ).toEqual( [ freshLogin, CLAUDE_START ] ) );
			expect( page ).not.toHaveBeenCalled();

			const origin = { social_account_type: 'claude', origin: 'login-form' };
			expect(
				actions
					.flatMap( ( action ) => action.meta?.analytics ?? [] )
					.map( ( { payload } ) => [ payload.name, payload.properties ] )
					.filter( ( [ name ] ) => name?.startsWith( 'calypso_login_social_link_' ) )
			).toEqual( [
				[ 'calypso_login_social_link_send_code', { ...origin, is_resend: false } ],
				[ 'calypso_login_social_link_send_code', { ...origin, is_resend: true } ],
				[ 'calypso_login_social_link_use_different_account', origin ],
				[ 'calypso_login_social_link_code_success', origin ],
			] );
		} );
	} );

	describe( 'returning from Claude logged in', () => {
		const currentUser = { ID: 7, username: 'me', email: 'me@example.com' };

		function renderReturn( query ) {
			const visits = stubLocation( `https://wordpress.com${ CALLBACK }` );
			respond( { 'exchange-social-auth-code': succeed( { access_token: 'GRANT-2' } ) } );
			const { store, actions } = createLoginStore( { path: CALLBACK, query, currentUser } );
			renderWithProvider( <Login socialService="claude" footer={ <p>Footer links</p> } />, {
				store,
			} );
			return { visits, actions };
		}

		// Catches the login form using the one-time code too, and "continue as" hiding the connect.
		test( 'connects Claude to the account once, then goes where the login was headed', async () => {
			awaitClaudeConnectReturn( CONNECTOR_REDIRECT );
			window.sessionStorage.setItem( CLAUDE_CONNECTOR_REDIRECT_KEY, CONNECTOR_REDIRECT );
			mockWpcomPost.mockResolvedValue( { redirect_to: CONNECTOR_REDIRECT } );

			const { visits } = renderReturn( CALLBACK_QUERY );

			await waitFor( () => expect( visits ).toEqual( [ CONNECTOR_REDIRECT ] ) );
			expect( requestsFor( 'exchange-social-auth-code' ) ).toHaveLength( 1 );
			expect( requestsFor( 'social-login-endpoint' ) ).toHaveLength( 0 );
			const connects = mockWpcomPost.mock.calls.filter(
				( [ path ] ) => path === '/me/social-login/connect'
			);
			expect( connects ).toEqual( [
				[
					'/me/social-login/connect',
					expect.objectContaining( { service: 'claude', access_token: 'GRANT-2' } ),
				],
			] );
			expect( window.sessionStorage ).toHaveLength( 0 );
		} );

		// Catches a cancel at Claude stranding someone who is already logged in, and their choice
		// going unrecorded.
		test( 'lets the person retry or go on after a cancel at Claude', async () => {
			awaitClaudeConnectReturn( CONNECTOR_REDIRECT );

			const { visits, actions } = renderReturn( { service: 'claude', error: 'access_denied' } );

			await userEvent.click( screen.getByRole( 'button', { name: 'Try again' } ) );
			expect( visits ).toEqual( [ CLAUDE_START ] );
			expect( getClaudeConnectReturn() ).toEqual( { redirectTo: CONNECTOR_REDIRECT } );

			await userEvent.click(
				screen.getByRole( 'button', { name: 'Continue without connecting' } )
			);
			expect( visits ).toEqual( [ CLAUDE_START, CONNECTOR_REDIRECT ] );
			expect( getClaudeConnectReturn() ).toBeNull();
			expect( mockWpcomPost ).not.toHaveBeenCalled();
			expect(
				actions
					.flatMap( ( action ) => action.meta?.analytics ?? [] )
					.map( ( { payload } ) => [ payload.name, payload.properties ] )
			).toEqual( [
				[ 'calypso_login_social_connect_retry_click', { social_account_type: 'claude' } ],
				[ 'calypso_login_social_connect_skip_click', { social_account_type: 'claude' } ],
			] );
		} );
	} );

	// Catches an abandoned choice connecting Claude to whoever logs in much later.
	test( 'forgets a pending connection that is too old', () => {
		startPendingClaudeConnect();
		vi.spyOn( Date, 'now' ).mockReturnValue( Date.now() + PENDING_CLAUDE_CONNECT_TTL_MS + 1 );

		expect( isClaudeConnectAwaitingLogin() ).toBe( false );
		expect( window.sessionStorage ).toHaveLength( 0 );
	} );
} );
