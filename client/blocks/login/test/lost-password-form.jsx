/**
 * @vitest-environment jsdom
 */
import config from '@automattic/calypso-config';
import { act, screen, render, waitFor, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import MockBlackboxChallenge from 'calypso/blocks/login/blackbox-challenge';
import LostPasswordForm from 'calypso/blocks/login/lost-password-form';
import { getBlackboxSessionId } from 'calypso/blocks/login/utils/get-blackbox-session-id';

vi.mock( 'react-redux', async () => ( {
	...( await vi.importActual( 'react-redux' ) ),
	useDispatch: vi.fn().mockImplementation( () => {} ),
} ) );

vi.mock( 'calypso/blocks/login/utils/get-blackbox-session-id', () => ( {
	getBlackboxSessionId: vi.fn().mockResolvedValue( undefined ),
} ) );

vi.mock( 'calypso/blocks/login/blackbox-challenge' );

const mockFetch = vi.fn();
global.fetch = mockFetch;

describe( 'LostPasswordForm', () => {
	afterEach( () => {
		mockFetch.mockClear();
		// Restore the flags to the enabled baseline from config/test.json.
		config.enable( 'blackbox' );
		config.enable( 'blackbox-lost-password' );
		getBlackboxSessionId.mockClear();
		getBlackboxSessionId.mockResolvedValue( undefined );
		MockBlackboxChallenge.blocked = false;
		delete window.Blackbox;
	} );

	test( 'displays a lost password form without errors', () => {
		render( <LostPasswordForm redirectToAfterLoginUrl="" oauth2ClientId="" locale="" /> );

		const userLogin = screen.getByLabelText( /Email address or username/i );
		expect( userLogin ).toBeInTheDocument();

		const btn = screen.getByRole( 'button', { name: /Reset my password/i } );
		expect( btn ).toBeInTheDocument();
		expect( btn ).toBeDisabled();

		expect( screen.queryByRole( 'alert' ) ).toBeNull();
	} );

	test( 'displays an error message when email is invalid', async () => {
		render( <LostPasswordForm redirectToAfterLoginUrl="" oauth2ClientId="" locale="" /> );

		await userEvent.type(
			screen.getByRole( 'textbox', { name: 'Email address or username' } ),
			'invalid@email'
		);
		// The error message is displayed after the user blurs the input.
		userEvent.tab();

		await waitFor( () => {
			expect( screen.getByRole( 'alert' ) ).toBeInTheDocument();
		} );

		const btn = screen.getByRole( 'button', { name: /Reset my password/i } );
		expect( btn ).toBeDisabled();
	} );

	test( 'enable submit button when email is valid', async () => {
		render( <LostPasswordForm redirectToAfterLoginUrl="" oauth2ClientId="" locale="" /> );

		await userEvent.type(
			screen.getByRole( 'textbox', { name: 'Email address or username' } ),
			'user@example.com'
		);
		// The error message is displayed after the user blurs the input.
		userEvent.tab();

		const btn = screen.getByRole( 'button', { name: /Reset my password/i } );
		expect( btn ).toBeEnabled();
	} );

	test( 'reset error message when email is valid', async () => {
		render( <LostPasswordForm redirectToAfterLoginUrl="" oauth2ClientId="" locale="" /> );

		await userEvent.type(
			screen.getByRole( 'textbox', { name: 'Email address or username' } ),
			'invalid@email'
		);
		// The error message is displayed after the user blurs the input.
		userEvent.tab();

		await userEvent.clear( screen.getByRole( 'textbox', { name: 'Email address or username' } ) );
		await userEvent.type(
			screen.getByRole( 'textbox', { name: 'Email address or username' } ),
			'user@example.com'
		);
		// The error message is displayed after the user blurs the input.
		userEvent.tab();

		await waitFor( () => {
			expect( screen.queryByRole( 'alert' ) ).toBeNull();
		} );
	} );

	test( 'reset error message when input is empty', async () => {
		render( <LostPasswordForm redirectToAfterLoginUrl="" oauth2ClientId="" locale="" /> );

		await userEvent.type(
			screen.getByRole( 'textbox', { name: 'Email address or username' } ),
			'invalid@email'
		);
		// The error message is displayed after the user blurs the input.
		userEvent.tab();

		await userEvent.clear( screen.getByRole( 'textbox', { name: 'Email address or username' } ) );
		// The error message is displayed after the user blurs the input.
		userEvent.tab();

		await waitFor( () => {
			expect( screen.queryByRole( 'alert' ) ).toBeNull();
		} );
	} );

	test( 'enable submit button when username is valid', async () => {
		render( <LostPasswordForm redirectToAfterLoginUrl="" oauth2ClientId="" locale="" /> );

		await userEvent.type(
			screen.getByRole( 'textbox', { name: 'Email address or username' } ),
			'validusername'
		);
		// The validation happens after the user blurs the input.
		userEvent.tab();

		const btn = screen.getByRole( 'button', { name: /Reset my password/i } );
		expect( btn ).toBeEnabled();
	} );

	test( 'enable submit button when short username is entered', async () => {
		render( <LostPasswordForm redirectToAfterLoginUrl="" oauth2ClientId="" locale="" /> );

		await userEvent.type(
			screen.getByRole( 'textbox', { name: 'Email address or username' } ),
			'ab'
		);
		// The validation happens after the user blurs the input.
		userEvent.tab();

		const btn = screen.getByRole( 'button', { name: /Reset my password/i } );
		expect( btn ).toBeEnabled();
		expect( screen.queryByRole( 'alert' ) ).toBeNull();
	} );

	test( 'enable submit button when username with special characters is entered', async () => {
		render( <LostPasswordForm redirectToAfterLoginUrl="" oauth2ClientId="" locale="" /> );

		await userEvent.type(
			screen.getByRole( 'textbox', { name: 'Email address or username' } ),
			'user123'
		);
		// The validation happens after the user blurs the input.
		userEvent.tab();

		const btn = screen.getByRole( 'button', { name: /Reset my password/i } );
		expect( btn ).toBeEnabled();
		expect( screen.queryByRole( 'alert' ) ).toBeNull();
	} );

	test( 'renders the "Need more help?" link below the submit button', () => {
		render( <LostPasswordForm redirectToAfterLoginUrl="" oauth2ClientId="" locale="" /> );

		const btn = screen.getByRole( 'button', { name: /Reset my password/i } );
		const helpLink = screen.getByRole( 'link', { name: /Need more help/i } );

		// eslint-disable-next-line no-bitwise
		const isFollowing = btn.compareDocumentPosition( helpLink ) & Node.DOCUMENT_POSITION_FOLLOWING;
		expect( isFollowing ).toBeTruthy();
	} );

	test( 'handles error messages coming from /wp-login.php?action=lostpassword', async () => {
		const mockHTMLResponse = `
			<body id="error-page">
				<div class="wp-die-message">You have exceeded the password reset limit, you can try again in 30 minutes. If you try again before then, it will increase the time you have to wait until you can reset your password.</div>
			</body>
		`;

		// First call to fetch will return this result only once.
		mockFetch.mockResolvedValueOnce( {
			ok: false,
			status: 400,
			text: vi.fn().mockResolvedValue( mockHTMLResponse ),
		} );

		render( <LostPasswordForm redirectToAfterLoginUrl="" oauth2ClientId="" locale="" /> );

		await userEvent.type(
			screen.getByRole( 'textbox', { name: 'Email address or username' } ),
			'user@example.com'
		);

		const btn = screen.getByRole( 'button', { name: /Reset my password/i } );
		await userEvent.click( btn );

		await waitFor( () => {
			expect( screen.getByRole( 'alert' ) ).toBeInTheDocument();
			expect( screen.getByRole( 'alert' ) ).toHaveTextContent(
				/You have exceeded the password reset limit/i
			);
		} );
	} );

	test( 'includes blackbox_session_id in the lost password request when available', async () => {
		// Gate + lost-password surface both on (the enabled baseline).
		getBlackboxSessionId.mockResolvedValue( 'ABCDEFGHIJKLMNOPQRSTuv' );

		mockFetch.mockResolvedValueOnce( {
			ok: true,
			status: 200,
			text: vi.fn().mockResolvedValue( '<html></html>' ),
		} );

		render( <LostPasswordForm redirectToAfterLoginUrl="" oauth2ClientId="" locale="" /> );

		await userEvent.type(
			screen.getByRole( 'textbox', { name: 'Email address or username' } ),
			'user@example.com'
		);

		await userEvent.click( screen.getByRole( 'button', { name: /Reset my password/i } ) );

		await waitFor( () => {
			expect( mockFetch ).toHaveBeenCalled();
		} );

		const [ url, options ] = mockFetch.mock.calls[ 0 ];
		expect( url ).toBe( 'https://example.com/wp-login.php?action=lostpassword' );
		expect( options.body.get( 'user_login' ) ).toBe( 'user@example.com' );
		expect( options.body.get( 'blackbox_session_id' ) ).toBe( 'ABCDEFGHIJKLMNOPQRSTuv' );
		expect( getBlackboxSessionId ).toHaveBeenCalledWith(
			expect.any( String ),
			expect.anything(),
			'password_reset'
		);
	} );

	test( 'omits blackbox_session_id when the lost-password feature flag is off', async () => {
		// Gate on, but the lost-password surface itself is disabled.
		config.disable( 'blackbox-lost-password' );
		getBlackboxSessionId.mockResolvedValue( 'ABCDEFGHIJKLMNOPQRSTuv' );

		mockFetch.mockResolvedValueOnce( {
			ok: true,
			status: 200,
			text: vi.fn().mockResolvedValue( '<html></html>' ),
		} );

		render( <LostPasswordForm redirectToAfterLoginUrl="" oauth2ClientId="" locale="" /> );

		await userEvent.type(
			screen.getByRole( 'textbox', { name: 'Email address or username' } ),
			'user@example.com'
		);

		await userEvent.click( screen.getByRole( 'button', { name: /Reset my password/i } ) );

		await waitFor( () => {
			expect( mockFetch ).toHaveBeenCalled();
		} );

		const [ , options ] = mockFetch.mock.calls[ 0 ];
		expect( options.body.get( 'blackbox_session_id' ) ).toBeNull();
		expect( getBlackboxSessionId ).not.toHaveBeenCalled();
	} );

	test( 'resets Blackbox when the lost password POST fails', async () => {
		window.Blackbox = { reset: vi.fn() };

		mockFetch.mockResolvedValueOnce( {
			ok: false,
			status: 400,
			text: vi.fn().mockResolvedValue( '' ),
		} );

		render( <LostPasswordForm redirectToAfterLoginUrl="" oauth2ClientId="" locale="" /> );

		await userEvent.type(
			screen.getByRole( 'textbox', { name: 'Email address or username' } ),
			'user@example.com'
		);

		await userEvent.click( screen.getByRole( 'button', { name: /Reset my password/i } ) );

		await waitFor( () => {
			expect( window.Blackbox.reset ).toHaveBeenCalledTimes( 1 );
		} );
	} );

	test( 'resets Blackbox when the lost password request cannot find a user', async () => {
		window.Blackbox = { reset: vi.fn() };

		mockFetch.mockResolvedValueOnce( {
			ok: true,
			status: 200,
			text: vi
				.fn()
				.mockResolvedValue( 'Lost Password [...] Unable to reset password [...] More help' ),
		} );

		render( <LostPasswordForm redirectToAfterLoginUrl="" oauth2ClientId="" locale="" /> );

		await userEvent.type(
			screen.getByRole( 'textbox', { name: 'Email address or username' } ),
			'user@example.com'
		);

		await userEvent.click( screen.getByRole( 'button', { name: /Reset my password/i } ) );

		await waitFor( () => {
			expect( window.Blackbox.reset ).toHaveBeenCalledTimes( 1 );
		} );
	} );

	test( 'sends no request when Enter submits while a challenge is blocking', async () => {
		MockBlackboxChallenge.blocked = true;
		getBlackboxSessionId.mockResolvedValue( 'ABCDEFGHIJKLMNOPQRSTuv' );

		render( <LostPasswordForm redirectToAfterLoginUrl="" oauth2ClientId="" locale="" /> );

		await userEvent.type(
			screen.getByRole( 'textbox', { name: 'Email address or username' } ),
			'user@example.com'
		);

		fireEvent.submit(
			screen.getByRole( 'textbox', { name: 'Email address or username' } ).closest( 'form' )
		);

		await waitFor( () => expect( getBlackboxSessionId ).not.toHaveBeenCalled() );
		expect( mockFetch ).not.toHaveBeenCalled();
	} );

	test( 'stops the submit button spinning when a challenge appears mid-submit', async () => {
		getBlackboxSessionId.mockReturnValue( new Promise( () => {} ) );

		render( <LostPasswordForm redirectToAfterLoginUrl="" oauth2ClientId="" locale="" /> );

		await userEvent.type(
			screen.getByRole( 'textbox', { name: 'Email address or username' } ),
			'user@example.com'
		);
		await userEvent.click( screen.getByRole( 'button', { name: /Reset my password/i } ) );

		const submitButton = screen.getByRole( 'button', { name: /Reset my password/i } );
		expect( submitButton ).toHaveClass( 'is-busy' );

		act( () => MockBlackboxChallenge.setBlocked( true ) );

		expect( submitButton ).not.toHaveClass( 'is-busy' );
		expect( submitButton ).toBeDisabled();
	} );

	describe( 'Woo Jetpack Connect account lookup', () => {
		const lookupResponse = ( data, status = 200 ) => ( {
			ok: status >= 200 && status < 300,
			status,
			json: vi.fn().mockResolvedValue( data ),
		} );
		const resetResponse = () => ( {
			ok: true,
			status: 200,
			text: vi.fn().mockResolvedValue( '<html></html>' ),
		} );
		const submit = async ( userLogin = 'user@example.com' ) => {
			render(
				<LostPasswordForm redirectToAfterLoginUrl="" oauth2ClientId="" locale="" isWooJPC />
			);
			await userEvent.type(
				screen.getByRole( 'textbox', { name: 'Email address or username' } ),
				userLogin
			);
			await userEvent.click( screen.getByRole( 'button', { name: /Reset my password/i } ) );
		};

		test( 'sends a fresh login session with the lookup and a new session with the reset request', async () => {
			getBlackboxSessionId
				.mockResolvedValueOnce( 'lookup-session' )
				.mockResolvedValueOnce( 'reset-session' );
			mockFetch
				.mockResolvedValueOnce( lookupResponse( { passwordless: false } ) )
				.mockResolvedValueOnce( resetResponse() );

			await submit( 'user+jpc@example.com' );

			await waitFor( () => expect( mockFetch ).toHaveBeenCalledTimes( 2 ) );
			expect( mockFetch.mock.calls[ 0 ][ 0 ] ).toBe(
				'https://public-api.wordpress.com/rest/v1.1/users/user%2Bjpc%40example.com/auth-options?blackbox_session_id=lookup-session'
			);
			const [ resetUrl, resetOptions ] = mockFetch.mock.calls[ 1 ];
			expect( resetUrl ).toBe( 'https://example.com/wp-login.php?action=lostpassword' );
			expect( resetOptions.body.get( 'blackbox_session_id' ) ).toBe( 'reset-session' );
			expect( getBlackboxSessionId.mock.calls ).toEqual( [
				[ expect.any( String ), expect.anything(), 'login', { fresh: true } ],
				[ expect.any( String ), expect.anything(), 'password_reset', { fresh: true } ],
			] );
		} );

		test( 'falls back to the reset request when the lookup fails', async () => {
			mockFetch
				.mockResolvedValueOnce( lookupResponse( { error: 'unknown_user' }, 404 ) )
				.mockResolvedValueOnce( resetResponse() );

			await submit();

			await waitFor( () => expect( mockFetch ).toHaveBeenCalledTimes( 2 ) );
			expect( mockFetch.mock.calls[ 1 ][ 0 ] ).toBe(
				'https://example.com/wp-login.php?action=lostpassword'
			);
		} );

		test( 'sends nothing when the form becomes inactive while collecting', async () => {
			getBlackboxSessionId.mockResolvedValueOnce( null );

			await submit();

			await waitFor( () => expect( getBlackboxSessionId ).toHaveBeenCalledTimes( 1 ) );
			expect( mockFetch ).not.toHaveBeenCalled();
			expect( screen.getByRole( 'button', { name: /Reset my password/i } ) ).not.toHaveClass(
				'is-busy'
			);
		} );

		test( 'looks up without a session when the lost-password feature flag is off', async () => {
			config.disable( 'blackbox-lost-password' );
			mockFetch
				.mockResolvedValueOnce( lookupResponse( { passwordless: false } ) )
				.mockResolvedValueOnce( resetResponse() );

			await submit();

			await waitFor( () => expect( mockFetch ).toHaveBeenCalledTimes( 2 ) );
			expect( mockFetch.mock.calls[ 0 ][ 0 ] ).toBe(
				'https://public-api.wordpress.com/rest/v1.1/users/user%40example.com/auth-options'
			);
			expect( getBlackboxSessionId ).not.toHaveBeenCalled();
		} );
	} );
} );
