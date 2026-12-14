/**
 * @vitest-environment jsdom
 */
import config from '@automattic/calypso-config';
import page from '@automattic/calypso-router';
import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { applyMiddleware, createStore } from 'redux';
import { thunk } from 'redux-thunk';
import { vi } from 'vitest';
import Login from 'calypso/blocks/login';
import SocialConnectPrompt from 'calypso/blocks/login/social-connect-prompt';
import { CLAUDE_CONNECTOR_REDIRECT_KEY } from 'calypso/blocks/login/utils/claude-connector';
import {
	PENDING_SOCIAL_LINK_KEY,
	PENDING_SOCIAL_LINK_TTL_MS,
	setUpPendingSocialLink,
} from 'calypso/blocks/login/utils/pending-social-link';
import { storeSocialConnectHandoff } from 'calypso/lib/login/social-connect-handoff-storage';
import { login } from 'calypso/login/controller';
import { SOCIAL_LOGIN_REQUEST_FAILURE } from 'calypso/state/action-types';
import loginReducer from 'calypso/state/login/reducer';
import noticesReducer from 'calypso/state/notices/reducer';
import initialReducer from 'calypso/state/reducer';
import routeReducer from 'calypso/state/route/reducer';
import { renderWithProvider } from 'calypso/test-helpers/testing-library';

vi.mock( '@automattic/calypso-router', () => ( { default: vi.fn() } ) );

vi.mock( '@automattic/calypso-config', async ( importOriginal ) => {
	const actual = await importOriginal();
	const isEnabled = ( flag ) => flag === 'sign-in-with-claude' || actual.isEnabled( flag );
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
const LINK_EMAIL = 'existing@example.com';
const GITHUB_CALLBACK = '/log-in/github/callback';
const GITHUB_QUERY = { code: 'GH-CODE', state: 'GH-STATE', service: 'github' };

/**
 * A fresh store, as after a page load, on the given login route.
 */
function createLoginStore( { path = '/log-in/claude/callback', query = {} } = {} ) {
	const reducer = initialReducer
		.addReducer( [ 'login' ], loginReducer )
		.addReducer( [ 'route' ], routeReducer )
		.addReducer( [ 'notices' ], noticesReducer );

	return createStore(
		reducer,
		{
			route: {
				path: { current: path },
				query: { current: query, initial: query },
			},
		},
		applyMiddleware( thunk )
	);
}

function claudeUserExists( store, authInfo = { service: 'claude', access_token: 'GRANT' } ) {
	act( () => {
		store.dispatch( {
			type: SOCIAL_LOGIN_REQUEST_FAILURE,
			error: { code: 'user_exists', email: LINK_EMAIL, message: 'exists' },
			authInfo,
		} );
	} );
}

function storedLink() {
	return JSON.parse( window.sessionStorage.getItem( PENDING_SOCIAL_LINK_KEY ) );
}

describe( 'Pending Claude account link across a page load', () => {
	const originalScrollTo = window.scrollTo;
	const originalFetch = window.fetch;

	beforeAll( () => {
		config.disable( 'blackbox' );
	} );

	beforeEach( () => {
		page.mockReset();
		mockWpcomPost.mockReset();
		window.scrollTo = vi.fn();
		window.sessionStorage.setItem( CLAUDE_CONNECTOR_REDIRECT_KEY, CONNECTOR_REDIRECT );
	} );

	afterEach( () => {
		window.scrollTo = originalScrollTo;
		window.fetch = originalFetch;
		window.sessionStorage.clear();
	} );

	// Catches the link living only in redux, so the page load after an Apple or GitHub login
	// forgets which Claude identity was waiting to be linked.
	test( 'keeps a Claude link through a page load and puts it back on a login route', () => {
		const before = createLoginStore();
		setUpPendingSocialLink( before, '/log-in/claude/callback' );

		claudeUserExists( before, { service: 'claude', access_token: 'GRANT', extra: 'not kept' } );

		expect( storedLink() ).toEqual( {
			service: 'claude',
			email: LINK_EMAIL,
			authInfo: { service: 'claude', access_token: 'GRANT' },
			savedAt: expect.any( Number ),
		} );

		const elsewhere = createLoginStore( { path: '/start' } );
		setUpPendingSocialLink( elsewhere, '/start/user' );
		expect( elsewhere.getState().login.socialAccountLink.isLinking ).toBe( false );

		const after = createLoginStore( { path: GITHUB_CALLBACK, query: GITHUB_QUERY } );
		setUpPendingSocialLink( after, `${ GITHUB_CALLBACK }?code=GH-CODE&state=GH-STATE` );

		expect( after.getState().login.socialAccountLink ).toEqual( {
			isLinking: true,
			email: LINK_EMAIL,
			authInfo: { service: 'claude', access_token: 'GRANT' },
		} );
	} );

	// Catches the controller taking signup's one-time handoff before the link is being watched, which
	// would lose it on an Apple or GitHub login.
	test( 'stores a Claude link handed over by signup', async () => {
		storeSocialConnectHandoff( { email: LINK_EMAIL, service: 'claude', access_token: 'GRANT' } );

		await login(
			{ path: '/log-in', params: {}, query: {}, store: createLoginStore( { path: '/log-in' } ) },
			vi.fn()
		);

		expect( storedLink() ).toMatchObject( {
			email: LINK_EMAIL,
			authInfo: { service: 'claude', access_token: 'GRANT' },
		} );
	} );

	// Catches the Google, Apple and GitHub links, which keep today's behavior, being stored too.
	test( 'stores nothing for a link to a service without the focused screen', () => {
		const store = createLoginStore();
		setUpPendingSocialLink( store, '/log-in' );

		act( () => {
			store.dispatch( {
				type: SOCIAL_LOGIN_REQUEST_FAILURE,
				error: { code: 'user_exists', email: LINK_EMAIL, message: 'exists' },
				authInfo: { service: 'google', access_token: 'GOOGLE-TOKEN', id_token: 'ID' },
			} );
		} );

		expect( window.sessionStorage.getItem( PENDING_SOCIAL_LINK_KEY ) ).toBeNull();
	} );

	// Catches a stored link coming back after the server's grant behind it has expired.
	test( 'ignores and removes a link older than the grant lifetime', () => {
		window.sessionStorage.setItem(
			PENDING_SOCIAL_LINK_KEY,
			JSON.stringify( {
				service: 'claude',
				email: LINK_EMAIL,
				authInfo: { service: 'claude', access_token: 'GRANT' },
				savedAt: Date.now() - PENDING_SOCIAL_LINK_TTL_MS - 1,
			} )
		);
		const store = createLoginStore();

		setUpPendingSocialLink( store, '/log-in' );

		expect( store.getState().login.socialAccountLink.isLinking ).toBe( false );
		expect( window.sessionStorage.getItem( PENDING_SOCIAL_LINK_KEY ) ).toBeNull();
	} );

	// Catches "Use a different account" leaving the link stored, so the next page load would put
	// the other person's Claude link back on the screen.
	test( 'removes the stored link on "Use a different account"', async () => {
		const store = createLoginStore();
		setUpPendingSocialLink( store, '/log-in' );
		claudeUserExists( store );
		expect( storedLink() ).not.toBeNull();

		renderWithProvider( <Login footer={ <p>Footer links</p> } />, { store } );
		await userEvent.click( screen.getByRole( 'button', { name: 'Use a different account' } ) );

		expect( store.getState().login.socialAccountLink.isLinking ).toBe( false );
		expect( window.sessionStorage.getItem( PENDING_SOCIAL_LINK_KEY ) ).toBeNull();
	} );

	// Catches a GitHub login that comes back to the page logging the owner in but not linking
	// Claude, or linking it without returning to the Claude connector.
	test( 'connects Claude after a GitHub login that left the page', async () => {
		// Before leaving for GitHub: the link starts, and the click remembers the connector.
		const before = createLoginStore();
		setUpPendingSocialLink( before, '/log-in/claude/callback' );
		claudeUserExists( before );
		window.sessionStorage.setItem( 'login_redirect_to', CONNECTOR_REDIRECT );

		window.fetch = vi.fn( async ( url ) => {
			if ( url.includes( 'action=exchange-social-auth-code' ) ) {
				return {
					ok: true,
					json: async () => ( { success: true, data: { access_token: 'GH-TOKEN' } } ),
				};
			}
			if ( url.includes( 'action=social-login-endpoint' ) ) {
				return {
					ok: true,
					json: async () => ( { success: true, data: { redirect_to: CONNECTOR_REDIRECT } } ),
				};
			}
			return { ok: false, status: 500, text: async () => '{}' };
		} );
		mockWpcomPost.mockImplementation( async ( path ) =>
			path === '/me/social-login/connect' ? { redirect_to: CONNECTOR_REDIRECT } : {}
		);

		// Back from GitHub: a new page load on its callback.
		const store = createLoginStore( { path: GITHUB_CALLBACK, query: GITHUB_QUERY } );
		setUpPendingSocialLink( store, `${ GITHUB_CALLBACK }?code=GH-CODE&state=GH-STATE` );

		const { unmount } = renderWithProvider( <Login footer={ <p>Footer links</p> } />, {
			store,
		} );

		await waitFor( () => expect( page ).toHaveBeenCalledWith( '/log-in/social-connect' ) );
		const socialLogin = window.fetch.mock.calls.find( ( [ url ] ) =>
			url.includes( 'action=social-login-endpoint' )
		);
		const body = new URLSearchParams( socialLogin[ 1 ].body );
		expect( body.get( 'service' ) ).toBe( 'github' );
		expect( body.get( 'access_token' ) ).toBe( 'GH-TOKEN' );
		expect( body.get( 'redirect_to' ) ).toBe( CONNECTOR_REDIRECT );

		unmount();

		const onConnectSuccess = vi.fn();
		renderWithProvider( <SocialConnectPrompt onSuccess={ onConnectSuccess } />, { store } );

		await waitFor( () => expect( onConnectSuccess ).toHaveBeenCalledTimes( 1 ) );
		expect( mockWpcomPost ).toHaveBeenCalledWith(
			'/me/social-login/connect',
			expect.objectContaining( {
				service: 'claude',
				access_token: 'GRANT',
				redirect_to: CONNECTOR_REDIRECT,
			} )
		);
		expect( window.sessionStorage.getItem( PENDING_SOCIAL_LINK_KEY ) ).toBeNull();
	} );

	// Catches a grant the server refused staying stored, so every later page load retries a link
	// that can't succeed.
	test( 'removes the stored link when the server refuses the grant', async () => {
		const store = createLoginStore( { path: '/log-in/social-connect' } );
		setUpPendingSocialLink( store, '/log-in' );
		claudeUserExists( store );
		mockWpcomPost.mockImplementation( async ( path ) => {
			if ( path === '/me/social-login/connect' ) {
				const error = new Error( 'Your Claude sign-in has expired. Please try again.' );
				error.error = 'claude_grant_invalid';
				throw error;
			}
			return {};
		} );

		renderWithProvider( <SocialConnectPrompt onSuccess={ vi.fn() } />, { store } );

		await waitFor( () =>
			expect( window.sessionStorage.getItem( PENDING_SOCIAL_LINK_KEY ) ).toBeNull()
		);
		expect( await screen.findByRole( 'button', { name: 'Connect' } ) ).toBeVisible();
	} );

	// Catches a stored link being put back while the browser is logged in to another account,
	// which the server would refuse to link.
	test( 'drops a stored link for another account than the one logged in', () => {
		const before = createLoginStore();
		setUpPendingSocialLink( before, '/log-in' );
		claudeUserExists( before );

		const after = createLoginStore();
		act( () => {
			after.dispatch( {
				type: 'CURRENT_USER_RECEIVE',
				user: { ID: 7, email: 'someone-else@example.com', username: 'someone' },
			} );
		} );
		setUpPendingSocialLink( after, '/log-in' );

		expect( after.getState().login.socialAccountLink.isLinking ).toBe( false );
		expect( window.sessionStorage.getItem( PENDING_SOCIAL_LINK_KEY ) ).toBeNull();
	} );
} );
