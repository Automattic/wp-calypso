/**
 * @vitest-environment jsdom
 */
import config from '@automattic/calypso-config';
import { browserLocation } from '@automattic/calypso-url';
import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import cookie from 'cookie';
import { applyMiddleware, createStore } from 'redux';
import { thunk } from 'redux-thunk';
import { vi } from 'vitest';
import Login from 'calypso/blocks/login';
import MockBlackboxChallenge from 'calypso/blocks/login/blackbox-challenge';
import ErrorNotice from 'calypso/blocks/login/error-notice';
import LoginForm from 'calypso/blocks/login/login-form';
import { getBlackboxSessionId } from 'calypso/blocks/login/utils/get-blackbox-session-id';
import { createSocialAccountAndRecord } from 'calypso/lib/signup/social-account';
import {
	LOGIN_AUTH_ACCOUNT_TYPE_REQUESTING,
	SOCIAL_LOGIN_REQUEST,
	SOCIAL_LOGIN_REQUEST_FAILURE,
} from 'calypso/state/action-types';
import loginReducer from 'calypso/state/login/reducer';
import initialReducer from 'calypso/state/reducer';
import routeReducer from 'calypso/state/route/reducer';
import { renderWithProvider } from 'calypso/test-helpers/testing-library';

vi.mock( '@automattic/calypso-config', async ( importOriginal ) => {
	const actual = await importOriginal();
	const isEnabled = ( flag ) => flag === 'sign-in-with-claude' || actual.isEnabled( flag );
	const mocked = Object.assign( ( key ) => actual.default( key ), actual.default, { isEnabled } );
	return { ...actual, default: mocked, isEnabled };
} );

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

vi.mock( 'calypso/lib/signup/social-account', () => ( {
	createSocialAccountAndRecord: vi.fn(),
} ) );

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

	test( 'shows the Claude button', () => {
		render( <LoginForm /> );

		expect( screen.getByRole( 'button', { name: 'Continue with Claude' } ) ).toBeVisible();
	} );

	describe( 'social login redirect', () => {
		const resume =
			'https://public-api.wordpress.com/oauth2-1/authorize?siwc_resume=abc&siwc_sig=def';
		const originalFetch = window.fetch;
		const mockFetch = vi.fn();

		beforeEach( () => {
			window.fetch = mockFetch;
		} );

		afterEach( () => {
			window.fetch = originalFetch;
			mockFetch.mockReset();
			window.sessionStorage.clear();
		} );

		test.each( [
			[ 'passes the query redirect_to to loginSocialUser for Claude', { prop: resume }, resume ],
			// An empty redirect_to sends the user to the normal post-login destination.
			[ 'sends a Claude login with no redirect to the normal destination', {}, '' ],
			[ 'keeps the redirectTo prop after a Claude login', { prop: '/me', stored: '/read' }, '/me' ],
			[ 'keeps the stored redirect after a Claude login', { stored: '/read' }, '/read' ],
		] )( '%s', async ( name, options, expected ) => {
			const { service = 'claude', prop, stored } = options;
			if ( stored ) {
				window.sessionStorage.setItem( 'login_redirect_to', stored );
			}
			mockFetch.mockImplementation( async ( url ) => {
				const isExchange = url.includes( 'action=exchange-social-auth-code' );
				const data = isExchange ? { access_token: 'GRANT', wpcom_user_id: null } : {};
				return { ok: true, json: async () => ( { success: true, data } ) };
			} );
			const onSuccess = vi.fn();

			render( <LoginForm onSuccess={ onSuccess } />, {
				initialState: {
					login: { redirectTo: { original: prop ?? null } },
					route: { query: { current: {}, initial: { service, code: 'HC', state: 'SS' } } },
				},
			} );

			await waitFor( () => expect( onSuccess ).toHaveBeenCalled() );
			const logins = mockFetch.mock.calls
				.filter( ( [ url ] ) => url.includes( 'action=social-login-endpoint' ) )
				.map( ( [ , init ] ) => new URLSearchParams( init.body ) );
			expect( logins ).toHaveLength( 1 );
			expect( logins[ 0 ].get( 'service' ) ).toBe( service );
			expect( logins[ 0 ].get( 'access_token' ) ).toBe( 'GRANT' );
			expect( logins[ 0 ].get( 'redirect_to' ) ).toBe( expected );
		} );

		const renderLinkingError = ( {
			redirectTo,
			code = 'claude_grant_invalid',
			isLinking = true,
		} ) =>
			render( <ErrorNotice />, {
				initialState: {
					login: {
						requestError: { code, message: 'SERVER-SAYS', field: 'global' },
						socialAccountLink: { isLinking },
						redirectTo: { original: redirectTo },
					},
					route: { query: { current: {}, initial: {} } },
				},
			} );

		test( 'shows Continue to redirectTo on claude_grant_invalid while linking', () => {
			renderLinkingError( { redirectTo: resume } );

			expect( screen.getByText( 'SERVER-SAYS' ) ).toBeVisible();
			expect( screen.getByRole( 'link', { name: 'Continue' } ) ).toHaveAttribute( 'href', resume );
		} );

		test( 'omits Continue for a missing or unsafe redirectTo', () => {
			const omitted = [
				{ redirectTo: null },
				{ redirectTo: '/me', code: 'user_not_found' },
				{ redirectTo: '/me', isLinking: false },
				{ redirectTo: 'javascript:alert(1)' },
				{ redirectTo: '//evil.example/x' },
				{ redirectTo: '/\\evil.example/x' },
				{ redirectTo: 'https://evil.example/x' },
				{ redirectTo: 'http://wordpress.com/log-in' },
				{ redirectTo: 'me' },
			];
			for ( const options of omitted ) {
				const { unmount } = renderLinkingError( options );
				expect( screen.getByText( 'SERVER-SAYS' ) ).toBeVisible();
				expect( screen.queryByRole( 'link', { name: 'Continue' } ) ).not.toBeInTheDocument();
				unmount();
			}

			renderLinkingError( { redirectTo: '/me' } );
			expect( screen.getByRole( 'link', { name: 'Continue' } ) ).toHaveAttribute( 'href', '/me' );
		} );
	} );

	describe( 'MCP social login without an account', () => {
		const authorizeUrl = 'https://public-api.wordpress.com/oauth2-1/authorize?client_id=123';
		const noticeText = /sign up for a new account/i;
		const createButtonName = 'Create an account';

		afterEach( () => {
			vi.unstubAllGlobals();
			vi.restoreAllMocks();
			createSocialAccountAndRecord.mockReset();
			window.sessionStorage.clear();
		} );

		const renderSocialReturn = ( redirectTo, code = 'unknown_user', service = 'google' ) => {
			vi.spyOn( window, 'scrollTo' ).mockImplementation( () => {} );
			vi.stubGlobal(
				'fetch',
				vi.fn( async ( url ) => {
					if ( url.includes( 'action=exchange-social-auth-code' ) ) {
						return {
							ok: true,
							json: async () => ( {
								success: true,
								data:
									service === 'github'
										? { access_token: 'GITHUB-ACCESS' }
										: { access_token: 'GOOGLE-ACCESS', id_token: 'GOOGLE-ID' },
							} ),
						};
					}
					return {
						ok: false,
						status: 400,
						text: async () =>
							JSON.stringify( {
								success: false,
								data: {
									errors: [ { code, message: 'Social login failed' } ],
									email: 'google@example.com',
								},
							} ),
					};
				} )
			);

			const query = { service, code: service === 'apple' ? undefined : 'CODE', state: 'STATE' };
			let socialServiceResponse;
			if ( service === 'apple' ) {
				const isEnabled = config.isEnabled;
				vi.spyOn( config, 'isEnabled' ).mockImplementation(
					( flag ) => flag.startsWith( 'sign-in-with-apple' ) || isEnabled( flag )
				);
				window.sessionStorage.setItem( 'siwa_state', query.state );
				socialServiceResponse = {
					client_id: config( 'apple_oauth_client_id' ),
					state: query.state,
					id_token: 'APPLE-ID',
					user_name: 'Test User',
					user_email: 'apple@example.com',
				};
			}
			return render(
				<Login
					socialService={ service }
					socialServiceResponse={ socialServiceResponse }
					locale="en"
				/>,
				{
					initialState: {
						login: { redirectTo: { original: redirectTo } },
						route: { query: { current: query, initial: query } },
					},
				}
			);
		};

		test( 'offers account creation and logs in the new account before resuming authorization', async () => {
			createSocialAccountAndRecord.mockResolvedValue( {
				username: 'newuser',
				bearerToken: 'NEW-BEARER',
			} );
			vi.spyOn( HTMLFormElement.prototype, 'submit' ).mockImplementation( () => {} );
			const { container } = renderSocialReturn( authorizeUrl );

			const create = await screen.findByRole( 'button', { name: createButtonName } );
			expect( screen.queryByText( noticeText ) ).not.toBeInTheDocument();
			await userEvent.click( create );

			expect( createSocialAccountAndRecord ).toHaveBeenCalledWith( {
				service: 'google',
				access_token: 'GOOGLE-ACCESS',
				id_token: 'GOOGLE-ID',
				signup_flow_name: 'account',
				flow: 'mcp-oauth',
				locale: 'en',
			} );
			const form = container.querySelector( 'form[action="https://wordpress.com/wp-login.php"]' );
			expect( form.querySelector( 'input[name="authorization"]' ) ).toHaveValue(
				'Bearer NEW-BEARER'
			);
			expect( form.querySelector( 'input[name="log"]' ) ).toHaveValue( 'newuser' );
			expect( form.querySelector( 'input[name="redirect_to"]' ) ).toHaveValue( authorizeUrl );
			expect( screen.queryByText( noticeText ) ).not.toBeInTheDocument();
		} );

		test.each( [
			[
				'apple',
				{
					id_token: 'APPLE-ID',
					userData: { user_name: 'Test User', user_email: 'apple@example.com' },
				},
			],
			[ 'github', { access_token: 'GITHUB-ACCESS', id_token: null } ],
		] )( 'uses the signup credentials for %s', async ( service, credentials ) => {
			createSocialAccountAndRecord.mockResolvedValue( {
				username: 'newuser',
				bearerToken: 'NEW-BEARER',
			} );
			vi.spyOn( HTMLFormElement.prototype, 'submit' ).mockImplementation( () => {} );
			renderSocialReturn( authorizeUrl, 'unknown_user', service );

			await userEvent.click( await screen.findByRole( 'button', { name: createButtonName } ) );

			expect( createSocialAccountAndRecord ).toHaveBeenCalledWith(
				expect.objectContaining( { service, ...credentials } )
			);
		} );

		test( 'starts a fresh login with the stored authorize redirect for an existing account', async () => {
			const assign = vi.spyOn( browserLocation, 'assign' ).mockImplementation( () => {} );
			window.sessionStorage.setItem( 'login_redirect_to', encodeURIComponent( authorizeUrl ) );
			renderSocialReturn( null );

			await userEvent.click(
				await screen.findByRole( 'button', { name: 'I already have an account' } )
			);

			expect( assign ).toHaveBeenCalledTimes( 1 );
			const [ path ] = assign.mock.calls[ 0 ];
			const destination = new URL( path, window.location.origin );
			expect( destination.pathname ).toBe( '/log-in' );
			expect( Object.fromEntries( destination.searchParams ) ).toEqual( {
				redirect_to: authorizeUrl,
			} );
			expect( createSocialAccountAndRecord ).not.toHaveBeenCalled();
		} );

		test( 'shows account creation errors without leaving the screen', async () => {
			createSocialAccountAndRecord.mockRejectedValue( new Error( 'Account creation failed' ) );
			renderSocialReturn( authorizeUrl );

			await userEvent.click( await screen.findByRole( 'button', { name: createButtonName } ) );

			expect( await screen.findByText( 'Account creation failed' ) ).toBeVisible();
			expect( screen.getByRole( 'button', { name: createButtonName } ) ).toBeEnabled();
		} );

		test.each( [ false, true ] )(
			'keeps the notice for ineligible returns (signup: %s)',
			async ( isSignup ) => {
				if ( isSignup ) {
					window.sessionStorage.setItem( 'signup_redirect_to', authorizeUrl );
				}
				renderSocialReturn( isSignup ? authorizeUrl : '/me' );

				expect( await screen.findByText( noticeText ) ).toBeVisible();
				expect(
					screen.queryByRole( 'button', { name: createButtonName } )
				).not.toBeInTheDocument();
			}
		);

		test( 'keeps the account linking flow for user_exists', async () => {
			renderSocialReturn( authorizeUrl, 'user_exists' );

			expect( await screen.findByText( /already a WordPress.com account for/i ) ).toBeVisible();
			expect( screen.queryByRole( 'button', { name: createButtonName } ) ).not.toBeInTheDocument();
		} );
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
