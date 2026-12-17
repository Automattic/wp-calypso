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
import ErrorNotice from 'calypso/blocks/login/error-notice';
import LoginForm from 'calypso/blocks/login/login-form';
import SocialConnectPrompt from 'calypso/blocks/login/social-connect-prompt';
import {
	PENDING_SOCIAL_LINK_KEY,
	setUpPendingSocialLink,
} from 'calypso/blocks/login/utils/pending-social-link';
import {
	SOCIAL_LINK_REDIRECT_KEY,
	getSocialLinkRedirect,
} from 'calypso/blocks/login/utils/social-link-redirect';
import {
	LOGIN_AUTH_ACCOUNT_TYPE_REQUEST_SUCCESS,
	MAGIC_LOGIN_REQUEST_LOGIN_EMAIL_FETCH,
	MAGIC_LOGIN_REQUEST_LOGIN_EMAIL_SUCCESS,
} from 'calypso/state/action-types';
import loginReducer from 'calypso/state/login/reducer';
import { getRedirectToSanitized, isTwoFactorEnabled } from 'calypso/state/login/selectors';
import noticesReducer from 'calypso/state/notices/reducer';
import initialReducer from 'calypso/state/reducer';
import routeReducer from 'calypso/state/route/reducer';
import { renderWithProvider } from 'calypso/test-helpers/testing-library';

const mockFlags = vi.hoisted( () => ( { claude: true, chatgpt: true } ) );
const mockWpcomPost = vi.hoisted( () => vi.fn() );

vi.mock( '@automattic/calypso-analytics', async ( importOriginal ) => ( {
	...( await importOriginal() ),
	getTracksAnonymousUserId: vi.fn( () => 'anon-test-id' ),
} ) );

vi.mock( 'calypso/lib/analytics/signup', async ( importOriginal ) => ( {
	...( await importOriginal() ),
	recordRegistration: vi.fn(),
} ) );

vi.mock( '@automattic/calypso-config', async ( importOriginal ) => {
	const actual = await importOriginal();
	const isEnabled = ( flag ) => {
		if ( flag === 'sign-in-with-claude' ) {
			return mockFlags.claude;
		}
		if ( flag === 'sign-in-with-chatgpt' ) {
			return mockFlags.chatgpt;
		}
		return actual.isEnabled( flag );
	};
	const mocked = Object.assign( ( key ) => actual.default( key ), actual.default, { isEnabled } );
	return { ...actual, default: mocked, isEnabled };
} );

vi.mock( 'calypso/blocks/login/utils/get-blackbox-session-id', () => ( {
	getBlackboxSessionId: vi.fn().mockResolvedValue( undefined ),
} ) );

vi.mock( 'calypso/blocks/login/blackbox-challenge' );

vi.mock( 'calypso/lib/wp', () => ( {
	default: { req: { post: ( ...args ) => mockWpcomPost( ...args ) } },
} ) );

vi.mock( 'wpcom-proxy-request', () => ( { reloadProxy: vi.fn() } ) );

const GRANT = 'fixture-grant';
let callbackCount = 0;
const DESTINATION = 'https://wordpress.com/me/security';

function errorResponse( code ) {
	return {
		ok: false,
		status: 400,
		text: async () =>
			JSON.stringify( {
				success: false,
				data: { email: 'person@example.test', errors: [ { code, message: 'fixture' } ] },
			} ),
	};
}

function okResponse( data ) {
	return { ok: true, json: async () => ( { success: true, data } ) };
}

describe( 'ChatGPT website login', () => {
	const originalFetch = window.fetch;
	const originalScrollTo = window.scrollTo;
	const mockFetch = vi.fn();

	beforeAll( () => {
		config.disable( 'blackbox' );
	} );

	beforeEach( () => {
		mockFlags.claude = true;
		mockFlags.chatgpt = true;
		window.fetch = mockFetch;
		window.scrollTo = vi.fn();
		vi.spyOn( browserLocation, 'assign' ).mockImplementation( () => {} );
		mockFetch.mockReset();
		mockWpcomPost.mockReset();
		window.sessionStorage.clear();
	} );

	afterEach( () => {
		window.fetch = originalFetch;
		window.scrollTo = originalScrollTo;
		window.sessionStorage.clear();
		jsdom.reconfigure( { url: 'https://example.com/' } );
		vi.restoreAllMocks();
	} );

	/**
	 * Lands on the callback as the provider sends it back, after a ChatGPT button click stored the
	 * destination the way trackLoginAndRememberRedirect does.
	 */
	function openCallback( result, { service = 'chatgpt', destination = DESTINATION } = {} ) {
		if ( destination ) {
			window.sessionStorage.setItem( 'login_redirect_to', destination );
		}
		const path = `/log-in/${ service }/callback`;
		callbackCount += 1;
		const query = { service, code: `fixture-code-${ callbackCount }`, state: 'fixture-state' };
		jsdom.reconfigure( { url: `https://wordpress.com${ path }` } );
		const reducer = initialReducer
			.addReducer( [ 'login' ], loginReducer )
			.addReducer( [ 'route' ], routeReducer )
			.addReducer( [ 'notices' ], noticesReducer );
		const store = createStore(
			reducer,
			{ route: { path: { current: path }, query: { current: query, initial: query } } },
			applyMiddleware( thunk )
		);
		mockFetch.mockImplementation( async ( endpoint, options ) => {
			if ( endpoint.includes( 'action=exchange-social-auth-code' ) ) {
				return okResponse( { access_token: GRANT } );
			}
			if ( endpoint.includes( 'action=social-login-endpoint' ) ) {
				return result === 'success'
					? okResponse( { redirect_to: new URLSearchParams( options.body ).get( 'redirect_to' ) } )
					: errorResponse( result );
			}
			if ( endpoint.includes( 'action=login-endpoint' ) ) {
				return okResponse( {
					redirect_to: new URLSearchParams( options.body ).get( 'redirect_to' ),
				} );
			}
			return okResponse( { type: 'regular' } );
		} );
		setUpPendingSocialLink( store, path );
		const onSuccess = vi.fn();
		const view = renderWithProvider(
			<>
				<ErrorNotice />
				<LoginForm socialService={ service } onSuccess={ onSuccess } />
			</>,
			{ store }
		);
		return { ...view, store, onSuccess };
	}

	const socialLoginBody = () =>
		new URLSearchParams(
			mockFetch.mock.calls
				.filter( ( [ url ] ) => url.includes( 'action=social-login-endpoint' ) )
				.at( -1 )[ 1 ].body
		);

	// The pending link record holds the grant on purpose (#1). Nothing else may.
	function assertGrantNotStored() {
		const others = Object.entries( window.sessionStorage ).filter(
			( [ key ] ) => key !== PENDING_SOCIAL_LINK_KEY
		);
		expect( JSON.stringify( others ) ).not.toContain( GRANT );
		expect( JSON.stringify( Object.entries( window.localStorage ) ) ).not.toContain( GRANT );
		expect( window.location.href ).not.toContain( GRANT );
	}

	// The login form has its own Continue button, so wait for the signup step itself.
	async function findSignupContinue() {
		await waitFor( () =>
			expect( document.querySelector( '.login__chatgpt-signup' ) ).not.toBeNull()
		);
		return screen.getByRole( 'button', { name: 'Continue' } );
	}

	test( 'logs in with the grant and goes to the destination the person started from', async () => {
		const { onSuccess } = openCallback( 'success' );

		await waitFor( () => expect( onSuccess ).toHaveBeenCalledTimes( 1 ) );
		expect( socialLoginBody().get( 'service' ) ).toBe( 'chatgpt' );
		expect( socialLoginBody().get( 'access_token' ) ).toBe( GRANT );
		expect( socialLoginBody().get( 'redirect_to' ) ).toBe( DESTINATION );
		expect( window.sessionStorage.getItem( SOCIAL_LINK_REDIRECT_KEY ) ).toBeNull();
	} );

	test( 'keeps the destination through the ownership proof and the explicit Connect', async () => {
		const { store, onSuccess, unmount } = openCallback( 'user_exists' );
		await screen.findByRole( 'button', { name: 'Email me a code' } );
		expect( getSocialLinkRedirect( 'chatgpt' ) ).toBe( DESTINATION );
		assertGrantNotStored();

		act( () =>
			store.dispatch( { type: LOGIN_AUTH_ACCOUNT_TYPE_REQUEST_SUCCESS, data: { type: 'regular' } } )
		);
		await userEvent.click( screen.getByRole( 'button', { name: 'Use your password instead' } ) );
		await waitFor( () => expect( screen.getByLabelText( /^password$/i ) ).toBeEnabled() );
		await userEvent.type( screen.getByLabelText( /^password$/i ), 'fixture' );
		await userEvent.click( screen.getByRole( 'button', { name: 'Log in and connect ChatGPT' } ) );

		await waitFor( () => expect( onSuccess ).toHaveBeenCalledTimes( 1 ) );
		const login = mockFetch.mock.calls.find( ( [ url ] ) =>
			url.includes( 'action=login-endpoint' )
		);
		expect( new URLSearchParams( login[ 1 ].body ).get( 'redirect_to' ) ).toBe( DESTINATION );
		expect( onSuccess ).toHaveBeenCalledWith( DESTINATION );
		unmount();

		mockWpcomPost.mockResolvedValue( {} );
		const onConnected = vi.fn();
		renderWithProvider( <SocialConnectPrompt onSuccess={ onConnected } />, { store } );
		expect( mockWpcomPost ).not.toHaveBeenCalled();
		await userEvent.click( screen.getByRole( 'button', { name: 'Connect' } ) );

		await waitFor( () => expect( onConnected ).toHaveBeenCalledTimes( 1 ) );
		expect( mockWpcomPost ).toHaveBeenCalledWith(
			'/me/social-login/connect',
			expect.objectContaining( {
				service: 'chatgpt',
				access_token: GRANT,
				redirect_to: DESTINATION,
			} )
		);
		expect( window.sessionStorage.getItem( SOCIAL_LINK_REDIRECT_KEY ) ).toBeNull();
	} );

	test( 'signs a new person up only on Continue and logs them in to the destination', async () => {
		vi.spyOn( HTMLFormElement.prototype, 'submit' ).mockImplementation( () => {} );
		mockWpcomPost.mockResolvedValue( {
			username: 'river-demo',
			bearer_token: 'fixture-bearer',
			user_id: 777,
			email: 'person@example.test',
			created_account: true,
		} );
		openCallback( 'unknown_user' );

		const button = await findSignupContinue();
		expect( document.querySelector( '#usernameOrEmail' ) ).toBeNull();
		expect( screen.getByText( /By continuing with any of the options below/i ) ).toBeVisible();
		expect( mockWpcomPost ).not.toHaveBeenCalled();
		assertGrantNotStored();

		await userEvent.click( button );

		await waitFor( () =>
			expect( document.querySelector( 'input[name="redirect_to"]' ) ).toHaveValue( DESTINATION )
		);
		expect( mockWpcomPost ).toHaveBeenCalledTimes( 1 );
		expect( mockWpcomPost ).toHaveBeenCalledWith(
			'/users/social/new',
			expect.objectContaining( { service: 'chatgpt', access_token: GRANT } )
		);
		expect( document.querySelector( 'input[name="log"]' ) ).toHaveValue( 'river-demo' );
	} );

	test( 'sends a new person without a destination to the home page, the account flow default', async () => {
		vi.spyOn( HTMLFormElement.prototype, 'submit' ).mockImplementation( () => {} );
		mockWpcomPost.mockResolvedValue( { username: 'river-demo', bearer_token: 'fixture-bearer' } );
		openCallback( 'unknown_user', { destination: null } );

		await userEvent.click( await findSignupContinue() );

		await waitFor( () =>
			expect( document.querySelector( 'input[name="redirect_to"]' ) ).toHaveValue(
				'https://wordpress.com/'
			)
		);
	} );

	test( 'shows a neutral notice and keeps the login page when the signup fails', async () => {
		mockWpcomPost.mockRejectedValue( Object.assign( new Error( 'SERVER-SAYS' ), { error: 'x' } ) );
		openCallback( 'unknown_user' );

		await userEvent.click( await findSignupContinue() );

		expect(
			await screen.findByText(
				'Something went wrong when trying to connect with ChatGPT. Please try again.'
			)
		).toBeVisible();
		await waitFor( () => expect( document.querySelector( '.login__chatgpt-signup' ) ).toBeNull() );
		expect( screen.queryByText( /SERVER-SAYS/ ) ).not.toBeInTheDocument();
	} );

	test( 'keeps Claude unknown_user on its own no-account screen', async () => {
		openCallback( 'unknown_user', { service: 'claude' } );

		expect( await screen.findByRole( 'button', { name: 'Create an account' } ) ).toBeVisible();
		expect( document.querySelector( '.login__chatgpt-signup' ) ).toBeNull();
		expect( mockWpcomPost ).not.toHaveBeenCalled();
	} );

	async function usePassword( store ) {
		await screen.findByRole( 'button', { name: 'Email me a code' } );
		act( () =>
			store.dispatch( { type: LOGIN_AUTH_ACCOUNT_TYPE_REQUEST_SUCCESS, data: { type: 'regular' } } )
		);
		await userEvent.click( screen.getByRole( 'button', { name: 'Use your password instead' } ) );
		await waitFor( () => expect( screen.getByLabelText( /^password$/i ) ).toBeEnabled() );
		await userEvent.type( screen.getByLabelText( /^password$/i ), 'fixture' );
		await userEvent.click( screen.getByRole( 'button', { name: 'Log in and connect ChatGPT' } ) );
	}

	test( 'keeps the destination through an emailed code proof', async () => {
		const { store, onSuccess } = openCallback( 'user_exists' );
		await userEvent.click( await screen.findByRole( 'button', { name: 'Email me a code' } ) );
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

		await waitFor( () => expect( onSuccess ).toHaveBeenCalledWith( DESTINATION ) );
		const verify = mockFetch.mock.calls.find( ( [ url ] ) => url.includes( 'action=magic-login' ) );
		expect( new URLSearchParams( verify[ 1 ].body ).get( 'redirect_to' ) ).toBe( DESTINATION );
	} );

	test( 'keeps the destination through a second factor after the password proof', async () => {
		const { store, onSuccess } = openCallback( 'user_exists' );
		const social = mockFetch.getMockImplementation();
		mockFetch.mockImplementation( async ( endpoint, options ) =>
			endpoint.includes( 'action=login-endpoint' )
				? okResponse( {
						redirect_to: new URLSearchParams( options.body ).get( 'redirect_to' ),
						user_id: 42,
						two_step_supported_auth_types: [ 'authenticator' ],
						two_step_nonce_authenticator: 'fixture-nonce',
					} )
				: social( endpoint, options )
		);

		await usePassword( store );

		await waitFor( () => expect( onSuccess ).toHaveBeenCalledWith( DESTINATION ) );
		expect( isTwoFactorEnabled( store.getState() ) ).toBe( true );
		expect( getRedirectToSanitized( store.getState() ) ).toBe( DESTINATION );
		expect( getSocialLinkRedirect( 'chatgpt' ) ).toBe( DESTINATION );

		mockWpcomPost.mockResolvedValue( {} );
		const onConnected = vi.fn();
		renderWithProvider( <SocialConnectPrompt onSuccess={ onConnected } />, { store } );
		await userEvent.click( screen.getByRole( 'button', { name: 'Connect' } ) );

		await waitFor( () => expect( onConnected ).toHaveBeenCalledTimes( 1 ) );
		expect( mockWpcomPost ).toHaveBeenCalledWith(
			'/me/social-login/connect',
			expect.objectContaining( { service: 'chatgpt', redirect_to: DESTINATION } )
		);
	} );

	test( 'drops the destination when the person uses a different account', async () => {
		openCallback( 'user_exists' );
		await screen.findByRole( 'button', { name: 'Email me a code' } );
		expect( getSocialLinkRedirect( 'chatgpt' ) ).toBe( DESTINATION );

		await userEvent.click( screen.getByRole( 'button', { name: /Use a different account/i } ) );

		await waitFor( () =>
			expect( window.sessionStorage.getItem( SOCIAL_LINK_REDIRECT_KEY ) ).toBeNull()
		);
	} );

	test.each( [ 'link_conflict', 'email_unverified', 'some_new_error' ] )(
		'drops the destination when the ChatGPT login fails with %s',
		async ( code ) => {
			window.sessionStorage.setItem(
				SOCIAL_LINK_REDIRECT_KEY,
				JSON.stringify( { service: 'chatgpt', redirectTo: DESTINATION, savedAt: Date.now() } )
			);
			openCallback( code );

			await waitFor( () =>
				expect( window.sessionStorage.getItem( SOCIAL_LINK_REDIRECT_KEY ) ).toBeNull()
			);
		}
	);

	test( 'drops the destination when the ChatGPT login fails for good', async () => {
		window.sessionStorage.setItem(
			SOCIAL_LINK_REDIRECT_KEY,
			JSON.stringify( { service: 'chatgpt', redirectTo: DESTINATION, savedAt: Date.now() } )
		);
		openCallback( 'link_conflict' );

		await waitFor( () =>
			expect( window.sessionStorage.getItem( SOCIAL_LINK_REDIRECT_KEY ) ).toBeNull()
		);
	} );

	test( 'never returns a stored destination off WordPress.com', () => {
		window.sessionStorage.setItem(
			SOCIAL_LINK_REDIRECT_KEY,
			JSON.stringify( {
				service: 'chatgpt',
				redirectTo: 'https://wordpress.com.example.test/',
				savedAt: Date.now(),
			} )
		);

		expect( getSocialLinkRedirect( 'chatgpt' ) ).toBeNull();
		expect( window.sessionStorage.getItem( SOCIAL_LINK_REDIRECT_KEY ) ).toBeNull();
	} );

	test( 'keeps the destination when GitHub proves ownership across a page load', async () => {
		const { unmount } = openCallback( 'user_exists' );
		await screen.findByRole( 'button', { name: 'Email me a code' } );
		await userEvent.click( screen.getByRole( 'button', { name: /GitHub/i } ) );
		expect( getSocialLinkRedirect( 'chatgpt' ) ).toBe( DESTINATION );
		unmount();

		const { onSuccess } = openCallback( 'success', { service: 'github', destination: null } );

		await waitFor( () => expect( onSuccess ).toHaveBeenCalledTimes( 1 ) );
		expect( socialLoginBody().get( 'service' ) ).toBe( 'github' );
		expect( socialLoginBody().get( 'redirect_to' ) ).toBe( DESTINATION );
	} );

	test( 'drops an abandoned link destination when an unrelated login starts', async () => {
		const first = openCallback( 'user_exists' );
		await screen.findByRole( 'button', { name: 'Email me a code' } );
		first.unmount();
		window.sessionStorage.removeItem( PENDING_SOCIAL_LINK_KEY );
		expect( getSocialLinkRedirect( 'chatgpt' ) ).toBe( DESTINATION );

		const store = createStore(
			initialReducer
				.addReducer( [ 'login' ], loginReducer )
				.addReducer( [ 'route' ], routeReducer ),
			{ route: { path: { current: '/log-in' }, query: { current: {}, initial: {} } } },
			applyMiddleware( thunk )
		);
		renderWithProvider( <LoginForm onSuccess={ vi.fn() } />, { store } );
		await userEvent.click( screen.getByRole( 'button', { name: 'Continue with GitHub' } ) );

		expect( window.sessionStorage.getItem( SOCIAL_LINK_REDIRECT_KEY ) ).toBeNull();
	} );

	test.each( [
		[ 'without signin_chatgpt', {}, false ],
		[ 'with signin_chatgpt=1', { signin_chatgpt: '1' }, true ],
	] )( 'on the login page %s', ( name, query, shown ) => {
		const store = createStore(
			initialReducer
				.addReducer( [ 'login' ], loginReducer )
				.addReducer( [ 'route' ], routeReducer ),
			{ route: { path: { current: '/log-in' }, query: { current: query, initial: query } } },
			applyMiddleware( thunk )
		);
		renderWithProvider( <LoginForm />, { store } );

		expect( screen.getAllByRole( 'button', { name: 'Continue with Claude' } ).length ).toBe( 1 );
		expect( screen.queryAllByRole( 'button', { name: 'Continue with ChatGPT' } ).length ).toBe(
			shown ? 1 : 0
		);
	} );

	test( 'reaches the signup step on a return that no longer has signin_chatgpt', async () => {
		openCallback( 'unknown_user' );

		expect( await findSignupContinue() ).toBeVisible();
		expect( window.location.search ).not.toContain( 'signin_chatgpt' );
	} );

	test( 'ignores a stored destination and offers no signup step with the flag off', async () => {
		window.sessionStorage.setItem(
			SOCIAL_LINK_REDIRECT_KEY,
			JSON.stringify( { service: 'chatgpt', redirectTo: DESTINATION, savedAt: Date.now() } )
		);
		mockFlags.chatgpt = false;

		expect( getSocialLinkRedirect( 'chatgpt' ) ).toBeNull();
		expect( window.sessionStorage.getItem( SOCIAL_LINK_REDIRECT_KEY ) ).toBeNull();

		openCallback( 'unknown_user' );
		await waitFor( () => expect( mockFetch ).toHaveBeenCalledTimes( 0 ) );
		expect( document.querySelector( '.login__chatgpt-signup' ) ).toBeNull();
	} );
} );
