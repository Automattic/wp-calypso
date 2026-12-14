/**
 * @vitest-environment jsdom
 */
import config from '@automattic/calypso-config';
import page from '@automattic/calypso-router';
import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import cookie from 'cookie';
import { applyMiddleware, createStore } from 'redux';
import { thunk } from 'redux-thunk';
import { vi } from 'vitest';
import MockBlackboxChallenge from 'calypso/blocks/login/blackbox-challenge';
import LoginForm from 'calypso/blocks/login/login-form';
import { getBlackboxSessionId } from 'calypso/blocks/login/utils/get-blackbox-session-id';
import {
	LOGIN_AUTH_ACCOUNT_TYPE_REQUESTING,
	LOGIN_AUTH_ACCOUNT_TYPE_REQUEST_FAILURE,
	LOGIN_EMAIL_SEND,
	SOCIAL_LOGIN_REQUEST,
	SOCIAL_LOGIN_REQUEST_FAILURE,
} from 'calypso/state/action-types';
import loginReducer from 'calypso/state/login/reducer';
import initialReducer from 'calypso/state/reducer';
import routeReducer from 'calypso/state/route/reducer';
import { renderWithProvider } from 'calypso/test-helpers/testing-library';

vi.mock( 'cookie', () =>
	( ( m ) => ( { ...m, default: m } ) )( {
		parse: vi.fn( () => ( { last_used_authentication_method: '' } ) ),
		serialize: vi.fn(),
	} )
);

vi.mock( 'calypso/blocks/login/utils/get-blackbox-session-id', () => ( {
	getBlackboxSessionId: vi.fn().mockResolvedValue( undefined ),
} ) );

vi.mock( 'calypso/blocks/login/blackbox-challenge' );
vi.mock( '@automattic/calypso-router', { spy: true } );

const render = ( el, options ) =>
	renderWithProvider( el, { ...options, reducers: { login: loginReducer, route: routeReducer } } );

describe( 'LoginForm', () => {
	// Blackbox is enabled in the test config; turn it off so these tests don't load the SDK.
	beforeAll( () => config.disable( 'blackbox' ) );

	test( 'displays a login form', async () => {
		render( <LoginForm socialAccountLink={ { isLinking: false } } /> );

		const username = screen.getByLabelText( /username/i );
		expect( username ).toBeInTheDocument();

		const password = screen.getByLabelText( /^password$/i );
		expect( password ).toBeInTheDocument();

		const btn = screen.getByRole( 'button', { name: /continue$/i } );
		expect( btn ).toBeInTheDocument();
	} );

	describe( 'unknown MCP logins', () => {
		const redirectTo = 'https://public-api.wordpress.com/oauth2-1/authorize?state=example';

		beforeEach( () => {
			const isEnabled = config.isEnabled.bind( config );
			vi.spyOn( config, 'isEnabled' ).mockImplementation(
				( key ) => key === 'login/use-magic-code' || isEnabled( key )
			);
			vi.mocked( page ).mockImplementation( () => {} );
		} );

		afterEach( () => {
			config.isEnabled.mockRestore();
			vi.mocked( page ).mockRestore();
		} );

		const renderUnknownUser = async ( usernameOrEmail ) => {
			const actions = [];
			const captureActions = () => ( next ) => ( action ) => {
				actions.push( action );
				return next( action );
			};
			const store = createStore(
				initialReducer
					.addReducer( [ 'login' ], loginReducer )
					.addReducer( [ 'route' ], routeReducer ),
				{
					login: { redirectTo: { original: redirectTo } },
					route: { query: { current: { redirect_to: redirectTo, from: 'test' }, initial: {} } },
				},
				applyMiddleware( thunk, captureActions )
			);
			render( <LoginForm />, { store } );
			await userEvent.type( screen.getByLabelText( /username/i ), usernameOrEmail );
			act( () => {
				store.dispatch( {
					type: LOGIN_AUTH_ACCOUNT_TYPE_REQUEST_FAILURE,
					error: { code: 'unknown_user', field: 'usernameOrEmail', message: 'Unknown user' },
				} );
			} );
			return actions.filter( ( action ) => action.type === LOGIN_EMAIL_SEND );
		};

		test( 'requests an account creation code and preserves the OAuth redirect', async () => {
			const email = 'new@example.com';
			expect( await renderUnknownUser( email ) ).toEqual( [
				expect.objectContaining( {
					email,
					redirect_to: redirectTo,
					createAccount: true,
					tokenType: 'code',
					flow: 'mcp',
				} ),
			] );
			const url = new URL( vi.mocked( page ).mock.lastCall[ 0 ], 'https://wordpress.com' );
			expect( url.pathname ).toBe( '/log-in/link' );
			expect( Object.fromEntries( url.searchParams ) ).toEqual( {
				email_address: email,
				redirect_to: redirectTo,
				from: 'test',
			} );
			expect( screen.queryByText( /create a new account/i ) ).not.toBeInTheDocument();
		} );

		test( 'keeps the unknown user error for a username', async () => {
			expect( await renderUnknownUser( 'new-user' ) ).toEqual( [] );
			expect( page ).not.toHaveBeenCalled();
			expect( screen.getByRole( 'alert' ) ).toHaveTextContent( 'Unknown user' );
		} );
	} );

	test( 'displays notice when social account is linking', async () => {
		render( <LoginForm />, {
			initialState: { login: { socialAccountLink: { isLinking: true } } },
		} );

		const notice = screen.getByText( /already a WordPress.com account for/i );
		expect( notice ).toBeVisible();
	} );

	test( 'displays notice when social account is linking and last used authentication method is set', async () => {
		cookie.parse.mockImplementationOnce( () => ( { last_used_authentication_method: 'google' } ) );

		render( <LoginForm isSocialFirst />, {
			initialState: { login: { socialAccountLink: { isLinking: true } } },
		} );

		const notice = screen.getByText( /already a WordPress.com account for/i );
		expect( notice ).toBeInTheDocument();
	} );

	test( 'displays notice when isUserAccountEmailUpdateRedirect is true', async () => {
		render( <LoginForm isUserAccountEmailUpdateRedirect /> );

		const notice = screen.getByText(
			/Please log in using the original email address for your account, not the updated email address you are verifying/i
		);
		expect( notice ).toBeInTheDocument();
	} );

	test( 'does not display the new user email notice by default', async () => {
		render( <LoginForm /> );

		const notice = screen.queryByText(
			/Please log in using the original email address for your account, not the updated email address you are verifying/i
		);
		expect( notice ).not.toBeInTheDocument();
	} );

	test( 'hides the notice when username input is changed', async () => {
		render( <LoginForm />, {
			initialState: { login: { socialAccountLink: { isLinking: true } } },
		} );

		const username = screen.getByLabelText( /username/i );
		await userEvent.type( username, 'test@example.com' );

		const notice = screen.queryByText( /already a WordPress.com account for/i );
		expect( notice ).not.toBeInTheDocument();
	} );

	test( 'shows the last used authentication method when `isSocialFirst` is true', async () => {
		cookie.parse.mockImplementationOnce( () => ( { last_used_authentication_method: 'google' } ) );

		const { container } = render( <LoginForm isSocialFirst /> );

		const badge = screen.getByText( /Last used/i );
		expect( badge ).toBeInTheDocument();

		const google = screen.getByText( /Continue with Google/i );
		expect( google ).toBeInTheDocument();

		const wrapper = container.querySelector( '.social-buttons__last-used' );
		expect( wrapper ).toContainElement( google.closest( 'button' ) );
	} );

	test( 'shows the Last used badge next to the email label when cookie is password', async () => {
		cookie.parse.mockImplementationOnce( () => ( {
			last_used_authentication_method: 'password',
		} ) );

		const { container } = render( <LoginForm isSocialFirst /> );

		const badge = screen.getByText( /Last used/i );
		expect( badge ).toBeInTheDocument();

		const label = container.querySelector( '.form-label.has-last-used-badge' );
		expect( label ).toBeInTheDocument();
		expect( label ).toContainElement( badge );
	} );

	test( 'honours the ?last_used= query-param override in non-production', async () => {
		// Cookie is empty — the badge can only appear via the dev-only query override.
		const { container } = render( <LoginForm isSocialFirst />, {
			initialState: {
				route: {
					query: {
						current: { last_used: 'google' },
						initial: {},
					},
				},
			},
		} );

		const badge = screen.getByText( /Last used/i );
		expect( badge ).toBeInTheDocument();

		const google = screen.getByText( /Continue with Google/i );
		expect( google ).toBeInTheDocument();

		const wrapper = container.querySelector( '.social-buttons__last-used' );
		expect( wrapper ).toContainElement( google.closest( 'button' ) );
	} );

	test( 'shows the password form alongside the last used badge when social account is linking', async () => {
		cookie.parse.mockImplementationOnce( () => ( { last_used_authentication_method: 'google' } ) );

		render( <LoginForm isSocialFirst />, {
			initialState: { login: { socialAccountLink: { isLinking: true } } },
		} );

		const username = screen.getByLabelText( /username/i );
		expect( username ).toBeInTheDocument();

		const password = screen.getByLabelText( /^password$/i );
		expect( password ).toBeInTheDocument();

		const btn = screen.getByRole( 'button', { name: /^Log in$/ } );
		expect( btn ).toBeInTheDocument();
	} );

	test( 'shows the password field for regular accounts', async () => {
		const { container } = render( <LoginForm isSocialFirst />, {
			initialState: {
				login: { authAccountType: 'regular' },
			},
		} );

		const passwordContainer = container.getElementsByClassName( 'login__form-password' )[ 0 ];
		expect( passwordContainer ).not.toHaveClass( 'is-hidden' );
	} );

	test( 'hides the password field for passwordless accounts', async () => {
		const { container } = render( <LoginForm isSocialFirst />, {
			initialState: {
				login: { authAccountType: 'passwordless' },
			},
		} );

		const passwordContainer = container.getElementsByClassName( 'login__form-password' )[ 0 ];
		expect( passwordContainer ).toHaveClass( 'is-hidden' );
	} );

	test( 'puts the lost-password link on the password label row once the field is shown', async () => {
		const { container } = render(
			<LoginForm isSocialFirst lostPasswordLink={ <a href="/">Lost your password?</a> } />,
			{ initialState: { login: { authAccountType: 'regular' } } }
		);

		const row = container.getElementsByClassName( 'login__form-password-label-row' )[ 0 ];
		expect( row ).toContainElement( screen.getByText( 'Password' ) );
		expect( row ).toContainElement( screen.getByRole( 'link', { name: 'Lost your password?' } ) );
	} );

	test( 'puts the lost-password link on the email label row when social is above the form', async () => {
		const { container } = render(
			<LoginForm
				isSocialFirst
				isSocialAboveForm
				lostPasswordLink={ <a href="/">Lost your password?</a> }
			/>
		);

		const row = container.getElementsByClassName( 'login__form-username-label-row' )[ 0 ];
		expect( row ).toContainElement( screen.getByRole( 'link', { name: 'Lost your password?' } ) );
		expect( container.getElementsByClassName( 'login__form-password-label-row' ) ).toHaveLength(
			0
		);
	} );

	test( 'does not render the lost-password link while the password field is hidden', async () => {
		const { container } = render(
			<LoginForm isSocialFirst lostPasswordLink={ <a href="/">Lost your password?</a> } />
		);

		expect( container.getElementsByClassName( 'login__form-password' )[ 0 ] ).toHaveClass(
			'is-hidden'
		);
		expect( screen.queryByRole( 'link', { name: 'Lost your password?' } ) ).not.toBeInTheDocument();
		expect( container.getElementsByClassName( 'login__form-password-label-row' ) ).toHaveLength(
			0
		);
	} );

	test( 'renders a plain password label when no lost-password link is passed', async () => {
		const { container } = render( <LoginForm isSocialFirst />, {
			initialState: { login: { authAccountType: 'regular' } },
		} );

		expect( screen.getByLabelText( /^password$/i ) ).toBeVisible();
		expect( container.getElementsByClassName( 'login__form-password-label-row' ) ).toHaveLength(
			0
		);
	} );

	test( 'shows "Continue" button text for passwordless accounts', async () => {
		render( <LoginForm isSocialFirst />, {
			initialState: {
				login: { authAccountType: 'passwordless' },
			},
		} );

		const btn = screen.getByRole( 'button', { name: /^Continue$/i } );
		expect( btn ).toBeInTheDocument();
	} );

	test( 'shows "Log in" button text for regular accounts', async () => {
		render( <LoginForm isSocialFirst />, {
			initialState: {
				login: { authAccountType: 'regular' },
			},
		} );

		const btn = screen.getByRole( 'button', { name: /^Log in$/ } );
		expect( btn ).toBeInTheDocument();
	} );

	test( 'shows the visual email-or-username label for Jetpack logins', async () => {
		render( <LoginForm isJetpack />, {
			initialState: {
				login: { socialAccountLink: { isLinking: false } },
				route: { query: { current: {}, initial: {} } },
			},
		} );

		const label = screen.getByText( 'Email address or username', {
			selector: 'span[aria-hidden="true"]',
		} );
		expect( label ).toBeInTheDocument();
	} );

	test( 'shows the default "Continue" button text for Jetpack logins', async () => {
		render( <LoginForm isJetpack />, {
			initialState: {
				login: { socialAccountLink: { isLinking: false } },
				route: { query: { current: {}, initial: {} } },
			},
		} );

		const btn = screen.getByRole( 'button', { name: /^Continue$/i } );
		expect( btn ).toBeInTheDocument();
	} );

	test( 'shows the username-only label when query flag is set', async () => {
		render( <LoginForm />, {
			initialState: {
				route: {
					query: {
						current: { username_only: 'true' },
						initial: {},
					},
				},
			},
		} );

		expect( screen.getByText( 'Your username' ) ).toBeInTheDocument();
	} );

	test( 'prefills the email from the OAuth2 redirect_to URL', async () => {
		render( <LoginForm />, {
			initialState: {
				route: {
					query: {
						current: {
							redirect_to:
								'https://public-api.wordpress.com/oauth2/authorize/?client_id=1&email_address=test%2Btag%40example.com',
						},
						initial: {},
					},
				},
			},
		} );

		expect( screen.getByLabelText( /username/i ) ).toHaveValue( 'test+tag@example.com' );
	} );

	test( 'prefers the top-level email_address over the one in redirect_to', async () => {
		render( <LoginForm />, {
			initialState: {
				route: {
					query: {
						current: {
							email_address: 'top@example.com',
							redirect_to:
								'https://public-api.wordpress.com/oauth2/authorize/?client_id=1&email_address=nested%40example.com',
						},
						initial: {},
					},
				},
			},
		} );

		expect( screen.getByLabelText( /username/i ) ).toHaveValue( 'top@example.com' );
	} );

	describe( 'Blackbox integration', () => {
		const mockFetch = vi.fn();

		// authAccountType 'regular' puts the form in password view so submitting
		// dispatches loginUser() directly (no account-type round-trip).
		const renderRegularLoginForm = () =>
			render( <LoginForm isSocialFirst onSuccess={ vi.fn() } redirectTo="" />, {
				initialState: { login: { authAccountType: 'regular' } },
			} );

		beforeEach( () => {
			config.enable( 'blackbox' );
			config.enable( 'blackbox-login' );
			window.fetch = mockFetch;
		} );

		afterEach( () => {
			// Restore the suite-wide baseline (Blackbox off).
			config.disable( 'blackbox' );
			mockFetch.mockReset();
			getBlackboxSessionId.mockReset();
			getBlackboxSessionId.mockResolvedValue( undefined );
			MockBlackboxChallenge.blocked = false;
			delete window.Blackbox;
		} );

		test( 'waits for Blackbox when looking up an account', async () => {
			let finish;
			getBlackboxSessionId.mockImplementationOnce(
				() => new Promise( ( resolve ) => ( finish = resolve ) )
			);
			render( <LoginForm isSocialFirst /> );
			await userEvent.type( screen.getByLabelText( /username/i ), 'someone@example.com' );
			await userEvent.click( screen.getByRole( 'button', { name: /continue$/i } ) );
			expect( getBlackboxSessionId ).toHaveBeenCalledTimes( 1 );
			expect( getBlackboxSessionId ).toHaveBeenCalledWith(
				config( 'blackbox_api_key' ),
				expect.any( AbortSignal ),
				'login'
			);
			expect( screen.getByRole( 'button', { name: /continue$/i } ) ).toBeDisabled();
			await act( async () => finish( null ) );
			expect( screen.getByRole( 'button', { name: /continue$/i } ) ).toBeEnabled();
		} );

		test( 'protects the account lookup after a social login requires account linking', async () => {
			const requests = [];
			const captureRequests = () => ( next ) => ( action ) => {
				if ( action.type === LOGIN_AUTH_ACCOUNT_TYPE_REQUESTING ) {
					requests.push( action );
				}
				return next( action );
			};
			const store = createStore(
				initialReducer
					.addReducer( [ 'login' ], loginReducer )
					.addReducer( [ 'route' ], routeReducer ),
				applyMiddleware( thunk, captureRequests )
			);
			getBlackboxSessionId.mockResolvedValue( 'social-session' );
			render( <LoginForm />, { store } );
			act( () => store.dispatch( { type: SOCIAL_LOGIN_REQUEST } ) );
			await act( async () => {
				store.dispatch( {
					type: SOCIAL_LOGIN_REQUEST_FAILURE,
					error: { code: 'user_exists', email: 'someone@example.com' },
					authInfo: { service: 'google' },
				} );
			} );
			expect( getBlackboxSessionId ).toHaveBeenCalledTimes( 1 );
			expect( getBlackboxSessionId ).toHaveBeenCalledWith(
				config( 'blackbox_api_key' ),
				expect.any( AbortSignal ),
				'login'
			);
			expect( requests ).toEqual( [
				expect.objectContaining( {
					usernameOrEmail: 'someone@example.com',
					blackboxSessionId: 'social-session',
				} ),
			] );
		} );

		test( 'does not collect for an account lookup when the login flag is off', async () => {
			config.disable( 'blackbox-login' );
			render( <LoginForm isSocialFirst /> );
			await userEvent.type( screen.getByLabelText( /username/i ), 'someone@example.com' );
			await userEvent.click( screen.getByRole( 'button', { name: /continue$/i } ) );
			expect( getBlackboxSessionId ).not.toHaveBeenCalled();
		} );

		test( 'cancels an inactive form without sending a login request', async () => {
			getBlackboxSessionId.mockResolvedValue( null );
			renderRegularLoginForm();
			await userEvent.click( screen.getByRole( 'button', { name: /Log In/i } ) );
			await waitFor( () =>
				expect( screen.getByRole( 'button', { name: /Log In/i } ) ).toBeEnabled()
			);
			expect( mockFetch ).not.toHaveBeenCalled();
		} );

		test( 'attaches blackbox_session_id to the login request when available', async () => {
			getBlackboxSessionId.mockResolvedValue( 'ABCDEFGHIJKLMNOPQRSTuv' );
			mockFetch.mockResolvedValueOnce( {
				ok: true,
				json: vi.fn().mockResolvedValue( { data: { two_step_notification_sent: 'app' } } ),
			} );

			renderRegularLoginForm();
			await userEvent.click( screen.getByRole( 'button', { name: /^Log in$/ } ) );

			await waitFor( () => expect( mockFetch ).toHaveBeenCalled() );

			const body = new URLSearchParams( mockFetch.mock.calls[ 0 ][ 1 ].body );
			expect( body.get( 'blackbox_session_id' ) ).toBe( 'ABCDEFGHIJKLMNOPQRSTuv' );
		} );

		test( 'omits blackbox_session_id when the login feature flag is off', async () => {
			config.disable( 'blackbox-login' );
			getBlackboxSessionId.mockResolvedValue( 'ABCDEFGHIJKLMNOPQRSTuv' );
			mockFetch.mockResolvedValueOnce( {
				ok: true,
				json: vi.fn().mockResolvedValue( { data: { two_step_notification_sent: 'app' } } ),
			} );

			renderRegularLoginForm();
			await userEvent.click( screen.getByRole( 'button', { name: /^Log in$/ } ) );

			await waitFor( () => expect( mockFetch ).toHaveBeenCalled() );

			const body = new URLSearchParams( mockFetch.mock.calls[ 0 ][ 1 ].body );
			expect( body.has( 'blackbox_session_id' ) ).toBe( false );
			expect( getBlackboxSessionId ).not.toHaveBeenCalled();
		} );

		test( 'resets Blackbox when the login request fails', async () => {
			window.Blackbox = { reset: vi.fn() };
			mockFetch.mockResolvedValueOnce( {
				ok: false,
				status: 400,
				text: vi.fn().mockResolvedValue( '' ),
			} );

			renderRegularLoginForm();
			await userEvent.click( screen.getByRole( 'button', { name: /^Log in$/ } ) );

			await waitFor( () => expect( window.Blackbox.reset ).toHaveBeenCalledTimes( 1 ) );
		} );

		test( 'sends no request when Enter submits while a challenge is blocking', async () => {
			MockBlackboxChallenge.blocked = true;
			getBlackboxSessionId.mockResolvedValue( 'ABCDEFGHIJKLMNOPQRSTuv' );

			renderRegularLoginForm();

			const form = document.querySelector( 'form[method="post"]' );
			act( () => {
				form.requestSubmit();
			} );

			await waitFor( () => expect( getBlackboxSessionId ).not.toHaveBeenCalled() );
			expect( mockFetch ).not.toHaveBeenCalled();
		} );

		test( 'sends only one login request when the form is submitted twice', async () => {
			getBlackboxSessionId.mockResolvedValue( 'ABCDEFGHIJKLMNOPQRSTuv' );
			mockFetch.mockResolvedValue( {
				ok: false,
				status: 400,
				text: vi.fn().mockResolvedValue( '' ),
			} );

			renderRegularLoginForm();

			const form = document.querySelector( 'form[method="post"]' );
			act( () => {
				form.requestSubmit();
				form.requestSubmit();
			} );

			await waitFor( () => expect( mockFetch ).toHaveBeenCalledTimes( 1 ) );
		} );
	} );
} );
