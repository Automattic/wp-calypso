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
	LOGIN_AUTH_ACCOUNT_TYPE_REQUEST_SUCCESS,
	LOGIN_EMAIL_SEND,
	MAGIC_LOGIN_REQUEST_LOGIN_EMAIL_ERROR,
	MAGIC_LOGIN_REQUEST_LOGIN_EMAIL_FETCH,
	MAGIC_LOGIN_REQUEST_LOGIN_EMAIL_SUCCESS,
} from 'calypso/state/action-types';
import { onError as onSendLoginEmailError } from 'calypso/state/data-layer/wpcom/auth/send-login-email';
import loginReducer from 'calypso/state/login/reducer';
import { getRedirectToSanitized } from 'calypso/state/login/selectors';
import noticesReducer from 'calypso/state/notices/reducer';
import initialReducer from 'calypso/state/reducer';
import routeReducer from 'calypso/state/route/reducer';
import { renderWithProvider } from 'calypso/test-helpers/testing-library';

const mockFlags = vi.hoisted( () => ( { claude: true } ) );

vi.mock( '@automattic/calypso-router', () => ( { default: vi.fn() } ) );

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

vi.mock( 'wpcom-proxy-request', () => ( { reloadProxy: vi.fn() } ) );

const mockWpcomPost = vi.hoisted( () => vi.fn() );
vi.mock( 'calypso/lib/wp', () => ( {
	default: { req: { post: ( ...args ) => mockWpcomPost( ...args ) } },
} ) );

// Google signs in through a popup, so its answer reaches the page without a page load. This
// stand-in answers as the popup does once Google approves.
vi.mock( 'calypso/components/social-buttons', async ( importOriginal ) => ( {
	...( await importOriginal() ),
	GoogleSocialButton: ( { responseHandler, onClick } ) => (
		<button
			type="button"
			data-social-service="google"
			onClick={ ( event ) => {
				onClick?.( event );
				responseHandler( { service: 'google', access_token: 'GOOGLE-TOKEN' } );
			} }
		>
			Continue with Google
		</button>
	),
} ) );

const CONNECTOR_REDIRECT =
	'https://public-api.wordpress.com/oauth2-1/authorize?client_id=99&idp_hint=claude&redirect_uri=https%3A%2F%2Fclaude.ai%2Fapi%2Fmcp%2Fauth_callback&response_type=code&state=oauth-state';
const LINK_EMAIL = 'existing@example.com';

function createLinkingStore( { accountType = 'regular' } = {} ) {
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
	const query = { service: 'claude' };
	const store = createStore(
		reducer,
		{
			login: {
				authAccountType: accountType,
				socialAccountLink: {
					isLinking: true,
					email: LINK_EMAIL,
					authInfo: { service: 'claude', access_token: 'GRANT' },
				},
			},
			route: {
				path: { current: '/log-in/claude/callback' },
				query: { current: query, initial: query },
			},
		},
		applyMiddleware( thunk, recordActions )
	);
	return { store, actions };
}

describe( 'Login block with a focused Claude account link', () => {
	const originalScrollTo = window.scrollTo;

	beforeAll( () => {
		config.disable( 'blackbox' );
	} );

	beforeEach( () => {
		mockFlags.claude = true;
		page.mockReset();
		window.scrollTo = vi.fn();
		window.sessionStorage.setItem( CLAUDE_CONNECTOR_REDIRECT_KEY, CONNECTOR_REDIRECT );
	} );

	afterEach( () => {
		window.scrollTo = originalScrollTo;
		window.sessionStorage.clear();
	} );

	// Catches the "link sent" handler moving to /log-in/link, a full page load that drops the link,
	// once the code email goes out.
	test( 'stays on the code step after the code email is sent', async () => {
		const { store } = createLinkingStore();

		renderWithProvider( <Login footer={ <p>Footer links</p> } />, { store } );
		await userEvent.click( screen.getByRole( 'button', { name: 'Email me a code' } ) );
		// Separate renders, as with the real request: the handler watches sending turn into sent.
		act( () => {
			store.dispatch( { type: MAGIC_LOGIN_REQUEST_LOGIN_EMAIL_FETCH } );
		} );
		act( () => {
			store.dispatch( {
				type: MAGIC_LOGIN_REQUEST_LOGIN_EMAIL_SUCCESS,
				response: { public_token: 'public-token' },
			} );
		} );

		expect( await screen.findByLabelText( 'Verification code character 1 of 6' ) ).toBeVisible();
		expect( page ).not.toHaveBeenCalled();
		expect( store.getState().login.socialAccountLink.isLinking ).toBe( true );
	} );

	// Catches a passwordless account getting a magic link, and a trip to /log-in/link, by itself as
	// soon as its type is known, before the user picks anything.
	test( 'sends nothing on its own for a passwordless account', () => {
		const { store, actions } = createLinkingStore( { accountType: null } );

		renderWithProvider( <Login footer={ <p>Footer links</p> } />, { store } );
		act( () => {
			store.dispatch( {
				type: LOGIN_AUTH_ACCOUNT_TYPE_REQUEST_SUCCESS,
				data: { type: 'passwordless' },
			} );
		} );

		expect( actions.filter( ( action ) => action.type === LOGIN_EMAIL_SEND ) ).toEqual( [] );
		expect( page ).not.toHaveBeenCalled();
		expect( screen.getByRole( 'button', { name: 'Email me a code' } ) ).toBeVisible();
	} );

	describe( 'after a verified code', () => {
		const originalFetch = window.fetch;

		afterEach( () => {
			window.fetch = originalFetch;
		} );

		async function verifyCode( store, data ) {
			window.fetch = vi.fn( async ( url ) =>
				url.includes( 'action=magic-login' )
					? { ok: true, json: async () => ( { success: true, data } ) }
					: { ok: false, status: 500, text: async () => '{}' }
			);

			renderWithProvider( <Login footer={ <p>Footer links</p> } />, { store } );
			await userEvent.click( screen.getByRole( 'button', { name: 'Email me a code' } ) );
			act( () => {
				store.dispatch( { type: MAGIC_LOGIN_REQUEST_LOGIN_EMAIL_FETCH } );
			} );
			act( () => {
				store.dispatch( {
					type: MAGIC_LOGIN_REQUEST_LOGIN_EMAIL_SUCCESS,
					response: { public_token: 'public-token' },
				} );
			} );
			await userEvent.click( await screen.findByLabelText( 'Verification code character 1 of 6' ) );
			await userEvent.keyboard( '123456' );
			await userEvent.click( screen.getByRole( 'button', { name: 'Verify code' } ) );
		}

		// Catches the code login leaving for redirect_to before the connect step links Claude.
		test( 'opens the connect step for an account without two-step authentication', async () => {
			const { store } = createLinkingStore();

			await verifyCode( store, { redirect_to: CONNECTOR_REDIRECT } );

			await waitFor( () => expect( page ).toHaveBeenCalledWith( '/log-in/social-connect' ) );
			expect( store.getState().login.socialAccountLink.isLinking ).toBe( true );
		} );

		// Catches a code login skipping the second factor, or sending it to the Jetpack two-step
		// screens, which don't lead back to the connect step.
		test( 'sends a two-step account to its second factor with the link intact', async () => {
			const { store } = createLinkingStore();

			await verifyCode( store, {
				redirect_to: CONNECTOR_REDIRECT,
				user_id: 42,
				two_step_notification_sent: 'none',
				two_step_supported_auth_types: [ 'authenticator' ],
				two_step_nonce_authenticator: 'nonce-abc',
			} );

			await waitFor( () => expect( page ).toHaveBeenCalledWith( '/log-in/authenticator' ) );
			expect( page ).not.toHaveBeenCalledWith( '/log-in/social-connect' );
			expect( page.mock.calls.flat().join( ' ' ) ).not.toContain( 'jetpack' );
			expect( store.getState().login.socialAccountLink.isLinking ).toBe( true );
		} );
	} );

	describe( 'for an account that cannot get a code', () => {
		const originalFetch = window.fetch;

		beforeEach( () => {
			mockWpcomPost.mockReset();
		} );

		afterEach( () => {
			window.fetch = originalFetch;
		} );

		function refuseCode( store ) {
			act( () => {
				store.dispatch( { type: MAGIC_LOGIN_REQUEST_LOGIN_EMAIL_FETCH } );
			} );
			// The send-login-email data layer's own error mapping, fed the error the v1.3 endpoint
			// returns when WPCOM_Magic_Login refuses the account.
			const failure = onSendLoginEmailError(
				{ requestLoginEmailFormFlow: true, tokenType: 'code' },
				{
					error: 'unauthorized',
					message: 'You’re not allowed to request a login link for this account.',
				}
			).find( ( action ) => action.type === MAGIC_LOGIN_REQUEST_LOGIN_EMAIL_ERROR );
			act( () => {
				store.dispatch( failure );
			} );
		}

		// Catches the raw server refusal leaving a passwordless account with no way forward.
		test( 'points a passwordless account at the service it signed up with', async () => {
			const { store } = createLinkingStore( { accountType: 'passwordless' } );

			renderWithProvider( <Login footer={ <p>Footer links</p> } />, { store } );
			await userEvent.click( screen.getByRole( 'button', { name: 'Email me a code' } ) );
			refuseCode( store );

			expect(
				screen.getByText(
					'This account can’t receive login codes. Log in with the service you used to create it.'
				)
			).toBeVisible();
			expect( screen.queryByText( /not allowed to request a login link/ ) ).not.toBeInTheDocument();
			expect( screen.getByRole( 'button', { name: 'Email me a code' } ) ).toBeDisabled();
			expect( screen.getByRole( 'button', { name: 'Continue with Google' } ) ).toBeVisible();
			expect(
				screen.queryByRole( 'button', { name: 'Use your password instead' } )
			).not.toBeInTheDocument();
			expect( page ).not.toHaveBeenCalled();
		} );

		// Catches the refusal hiding the password option from an account that has one.
		test( 'keeps the password option for an account that has a password', async () => {
			const { store } = createLinkingStore();

			renderWithProvider( <Login footer={ <p>Footer links</p> } />, { store } );
			await userEvent.click( screen.getByRole( 'button', { name: 'Email me a code' } ) );
			refuseCode( store );

			expect( screen.getByText( /Use your password, or log in with the service/ ) ).toBeVisible();
			expect( screen.getByRole( 'button', { name: 'Use your password instead' } ) ).toBeVisible();
		} );

		// Catches a Google login logging the user in but dropping the pending Claude link, or
		// returning somewhere other than the Claude connector.
		test( 'connects Claude after the account owner logs in with Google', async () => {
			window.fetch = vi.fn( async ( url ) =>
				url.includes( 'action=social-login-endpoint' )
					? {
							ok: true,
							json: async () => ( { success: true, data: { redirect_to: CONNECTOR_REDIRECT } } ),
						}
					: { ok: false, status: 500, text: async () => '{}' }
			);
			mockWpcomPost.mockImplementation( async ( path ) =>
				path === '/me/social-login/connect' ? { redirect_to: CONNECTOR_REDIRECT } : {}
			);
			const { store } = createLinkingStore( { accountType: 'passwordless' } );

			const { unmount } = renderWithProvider( <Login footer={ <p>Footer links</p> } />, {
				store,
			} );
			await userEvent.click( screen.getByRole( 'button', { name: 'Continue with Google' } ) );

			await waitFor( () => expect( page ).toHaveBeenCalledWith( '/log-in/social-connect' ) );
			const socialLogins = window.fetch.mock.calls.filter( ( [ url ] ) =>
				url.includes( 'action=social-login-endpoint' )
			);
			expect( socialLogins ).toHaveLength( 1 );
			const body = new URLSearchParams( socialLogins[ 0 ][ 1 ].body );
			expect( body.get( 'service' ) ).toBe( 'google' );
			expect( body.get( 'redirect_to' ) ).toBe( CONNECTOR_REDIRECT );
			expect( store.getState().login.socialAccountLink ).toEqual(
				expect.objectContaining( {
					isLinking: true,
					authInfo: { service: 'claude', access_token: 'GRANT' },
				} )
			);

			unmount();

			// The connect step the login block opens links Claude, then returns to the connector.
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
			expect( getRedirectToSanitized( store.getState() ) ).toBe( CONNECTOR_REDIRECT );
		} );
	} );

	// Catches the footer's lost-password and signup links, which leave the app, on the link screen.
	test( 'hides the login footer on the link screen', () => {
		const { store } = createLinkingStore();

		renderWithProvider( <Login footer={ <p>Footer links</p> } />, { store } );

		expect( screen.queryByText( 'Footer links' ) ).not.toBeInTheDocument();
	} );
} );
