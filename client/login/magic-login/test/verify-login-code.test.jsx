/** @vitest-environment jsdom */
import { recordTracksEvent } from '@automattic/calypso-analytics';
import page from '@automattic/calypso-router';
import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { I18N, I18NContext } from 'i18n-calypso';
import { applyMiddleware, combineReducers, createStore } from 'redux';
import { thunk } from 'redux-thunk';
import { vi } from 'vitest';
import { navigate } from 'calypso/lib/navigate';
import { LoginContext } from 'calypso/login/login-context';
import { SOCIAL_CONNECT_ACCOUNT_LINKING_CANCEL } from 'calypso/state/action-types';
import loginReducer from 'calypso/state/login/reducer';
import routeReducer from 'calypso/state/route/reducer';
import { renderWithProvider } from 'calypso/test-helpers/testing-library';
import VerifyLoginCode from '../verify-login-code';
import { getMcpOAuthQuery, getRecordedSteps } from './fixtures/mcp-oauth-query';

const mockIsWebAuthnSupported = vi.fn();
const mockReboot = vi.fn();

vi.mock( '@automattic/calypso-analytics', async ( importOriginal ) => ( {
	...( await importOriginal() ),
	getTrackingPrefs: () => ( { buckets: { analytics: true } } ),
	recordTracksEvent: vi.fn(),
} ) );
vi.mock( '@automattic/calypso-router', () => ( { default: vi.fn() } ) );
vi.mock( 'calypso/lib/navigate', () => ( { navigate: vi.fn() } ) );
vi.mock( 'calypso/lib/webauthn', async () => ( {
	...( await vi.importActual( 'calypso/lib/webauthn' ) ),
	isWebAuthnSupported: () => mockIsWebAuthnSupported(),
} ) );
// The thunk only runs when it is dispatched, so a bare call never reaches `mockReboot`.
vi.mock( 'calypso/state/login/actions/reboot-after-login', () => ( {
	rebootAfterLogin: ( tracksEventArgs ) => () => mockReboot( tracksEventArgs ),
} ) );

const REDIRECT_TO = 'https://wordpress.com/jetpack/connect/authorize?client_id=123';

// Answers the magic code authenticate request the way the endpoint does.
const respondWith = ( data ) => {
	globalThis.fetch = vi.fn().mockResolvedValue( {
		ok: true,
		json: async () => ( { success: true, data } ),
	} );
};

// The endpoint answers a two-step account with a challenge instead of logging it in.
const respondWithTwoStepChallenge = ( twoStepData ) =>
	respondWith( {
		redirect_to: REDIRECT_TO,
		user_id: 123,
		two_step_notification_sent: 'none',
		...twoStepData,
	} );

const submitCode = async ( { localeSlug = 'en' } = {} ) => {
	const i18n = new I18N();
	i18n.setLocale( { '': { localeSlug } } );

	renderWithProvider(
		<I18NContext.Provider value={ i18n }>
			<LoginContext.Provider value={ { setHeaders: vi.fn() } }>
				<VerifyLoginCode publicToken="public-token" usernameOrEmail="user@example.com" />
			</LoginContext.Provider>
		</I18NContext.Provider>,
		{ reducers: { login: loginReducer } }
	);

	const user = userEvent.setup();
	await user.click( screen.getByLabelText( 'Verification code character 1 of 6' ) );
	await user.keyboard( '123456' );
	await user.click( screen.getByRole( 'button', { name: 'Verify code' } ) );
};

describe( 'VerifyLoginCode', () => {
	const originalFetch = globalThis.fetch;

	beforeEach( () => {
		vi.clearAllMocks();
		mockIsWebAuthnSupported.mockReturnValue( false );
	} );

	afterEach( () => {
		globalThis.fetch = originalFetch;
	} );

	it( 'sends an account without two-step authentication to the redirect URL', async () => {
		respondWith( { redirect_to: REDIRECT_TO } );

		await submitCode();

		await waitFor( () => expect( navigate ).toHaveBeenCalledWith( REDIRECT_TO ) );
		expect( page ).not.toHaveBeenCalled();
		expect( mockReboot ).not.toHaveBeenCalled();
	} );

	it( 'marks a redirect to a post on a WordPress.com site so iOS keeps it in the browser', async () => {
		respondWith( { redirect_to: 'https://example.wordpress.com/2024/05/01/my-post/' } );

		await submitCode();

		await waitFor( () =>
			expect( navigate ).toHaveBeenCalledWith(
				'https://example.wordpress.com/2024/05/01/my-post/?open_in_browser=1'
			)
		);
	} );

	it( 'reboots an account without two-step authentication when there is no redirect URL', async () => {
		// The endpoint leaves out `data` when the login has no valid redirect URL.
		respondWith( undefined );

		await submitCode();

		await waitFor( () => expect( mockReboot ).toHaveBeenCalledWith( { magic_login: 1 } ) );
		expect( navigate ).not.toHaveBeenCalled();
		expect( page ).not.toHaveBeenCalled();
	} );

	it( 'routes a passkey account to the security key prompt when the browser supports WebAuthn', async () => {
		mockIsWebAuthnSupported.mockReturnValue( true );
		respondWithTwoStepChallenge( {
			two_step_supported_auth_types: [ 'webauthn', 'authenticator', 'backup' ],
		} );

		await submitCode();

		await waitFor( () =>
			expect( page ).toHaveBeenCalledWith(
				`/log-in/jetpack/webauthn?redirect_to=${ encodeURIComponent( REDIRECT_TO ) }`
			)
		);
		expect( navigate ).not.toHaveBeenCalled();
	} );

	it( 'routes a passkey account without an authenticator app to the backup code prompt when the browser lacks WebAuthn', async () => {
		respondWithTwoStepChallenge( {
			two_step_supported_auth_types: [ 'webauthn', 'backup' ],
		} );

		await submitCode();

		await waitFor( () =>
			expect( page ).toHaveBeenCalledWith(
				`/log-in/jetpack/backup?redirect_to=${ encodeURIComponent( REDIRECT_TO ) }`
			)
		);
		expect( navigate ).not.toHaveBeenCalled();
	} );

	it( 'keeps the active locale in the second-factor URL', async () => {
		respondWithTwoStepChallenge( {
			two_step_supported_auth_types: [ 'webauthn', 'backup' ],
		} );

		await submitCode( { localeSlug: 'fr' } );

		await waitFor( () =>
			expect( page ).toHaveBeenCalledWith(
				`/log-in/jetpack/backup/fr?redirect_to=${ encodeURIComponent( REDIRECT_TO ) }`
			)
		);
	} );
} );

describe( 'VerifyLoginCode MCP OAuth step', () => {
	const renderCode = ( query ) => {
		vi.mocked( recordTracksEvent ).mockClear();
		return renderWithProvider(
			<VerifyLoginCode publicToken="public-token" usernameOrEmail="user@example.com" />,
			{
				reducers: { login: loginReducer, route: routeReducer },
				initialState: { route: { query: { current: query } } },
			}
		);
	};

	it( 'records the code form once', async () => {
		renderCode( getMcpOAuthQuery() );
		await userEvent.type( screen.getByLabelText( 'Verification code character 1 of 6' ), '1' );

		expect( getRecordedSteps( vi.mocked( recordTracksEvent ) ) ).toEqual( [
			{
				step: 'email_verify',
				result: 'required',
				method: 'email_code',
				entry: 'unknown',
				path: 'unknown',
			},
		] );
	} );

	it( 'keeps the linking path from the form to the answer', async () => {
		vi.mocked( recordTracksEvent ).mockClear();
		const originalFetch = window.fetch;
		let answer;
		window.fetch = vi.fn( () => new Promise( ( resolve ) => ( answer = resolve ) ) );
		const store = createStore(
			combineReducers( { login: loginReducer, route: routeReducer } ),
			{
				login: { socialAccountLink: { isLinking: true, email: 'user@example.com' } },
				route: { query: { current: getMcpOAuthQuery() } },
			},
			applyMiddleware( thunk )
		);
		renderWithProvider(
			<VerifyLoginCode publicToken="public-token" usernameOrEmail="user@example.com" />,
			{ store }
		);
		await userEvent.click( screen.getByLabelText( 'Verification code character 1 of 6' ) );
		await userEvent.keyboard( '123456' );
		await userEvent.click( screen.getByRole( 'button', { name: 'Verify code' } ) );
		// Leaving the link while the code is checked must not relabel the answer or the form.
		act( () => {
			store.dispatch( { type: SOCIAL_CONNECT_ACCOUNT_LINKING_CANCEL } );
		} );

		const steps = () => getRecordedSteps( vi.mocked( recordTracksEvent ) );
		expect( steps() ).toHaveLength( 2 );
		await act( async () => answer( { ok: false, status: 403, text: async () => '{}' } ) );
		await waitFor( () => expect( steps() ).toHaveLength( 3 ) );
		window.fetch = originalFetch;
		const step = {
			step: 'email_verify',
			method: 'email_code',
			entry: 'unknown',
			path: 'linking',
		};
		expect( steps() ).toEqual( [
			{ ...step, result: 'required' },
			{ ...step, result: 'started' },
			{ ...step, result: 'failure', reason: 'verification_failed' },
		] );
	} );

	it( 'records nothing for a login outside MCP', () => {
		renderCode( {} );

		expect( getRecordedSteps( vi.mocked( recordTracksEvent ) ) ).toEqual( [] );
	} );
} );
