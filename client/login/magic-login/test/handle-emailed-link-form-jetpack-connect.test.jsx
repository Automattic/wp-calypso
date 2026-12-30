/** @vitest-environment jsdom */
import page from '@automattic/calypso-router';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import {
	rememberRequestedLink,
	wasLinkRequested,
} from 'calypso/state/login/magic-login/requested-links';
import loginReducer from 'calypso/state/login/reducer';
import { renderWithProvider } from 'calypso/test-helpers/testing-library';
import HandleEmailedLinkFormJetpackConnect from '../handle-emailed-link-form-jetpack-connect';

const mockIsWebAuthnSupported = vi.fn();

vi.mock( '@automattic/calypso-router', () => ( { default: vi.fn() } ) );
vi.mock( '../emailed-login-link-expired', () => ( { default: () => null } ) );
vi.mock( 'calypso/lib/webauthn', async () => ( {
	...( await vi.importActual( 'calypso/lib/webauthn' ) ),
	isWebAuthnSupported: () => mockIsWebAuthnSupported(),
} ) );

// Answers the magic link authenticate request with a two-step challenge, as the
// endpoint does for an account with two-step authentication.
const respondWithTwoStepChallenge = ( twoStepData ) => {
	globalThis.fetch = vi.fn().mockResolvedValue( {
		ok: true,
		json: async () => ( {
			success: true,
			data: {
				user_id: 123,
				two_step_notification_sent: 'none',
				...twoStepData,
			},
		} ),
	} );
};

const renderForm = ( options ) =>
	renderWithProvider(
		<HandleEmailedLinkFormJetpackConnect emailAddress="user@example.com" token="a-token" />,
		{ reducers: { login: loginReducer }, ...options }
	);

describe( 'HandleEmailedLinkFormJetpackConnect 2FA handoff', () => {
	const originalFetch = globalThis.fetch;

	beforeEach( () => {
		vi.clearAllMocks();
		mockIsWebAuthnSupported.mockReturnValue( false );
		window.localStorage.clear();
		rememberRequestedLink( 'user@example.com' );
	} );

	afterEach( () => {
		globalThis.fetch = originalFetch;
	} );

	it( 'routes a passkey account to the security key prompt when the browser supports WebAuthn', async () => {
		mockIsWebAuthnSupported.mockReturnValue( true );
		respondWithTwoStepChallenge( {
			two_step_supported_auth_types: [ 'webauthn', 'authenticator', 'backup' ],
		} );

		renderForm();

		await waitFor( () => expect( page ).toHaveBeenCalledWith( '/log-in/jetpack/webauthn' ) );
	} );

	it( 'routes a passkey account without an authenticator app to the backup code prompt when the browser lacks WebAuthn', async () => {
		respondWithTwoStepChallenge( {
			two_step_supported_auth_types: [ 'webauthn', 'backup' ],
		} );

		renderForm();

		await waitFor( () => expect( page ).toHaveBeenCalledWith( '/log-in/jetpack/backup' ) );
	} );
} );

describe( 'HandleEmailedLinkFormJetpackConnect confirmation', () => {
	const originalFetch = globalThis.fetch;

	beforeEach( () => {
		vi.clearAllMocks();
		window.localStorage.clear();
		respondWithTwoStepChallenge( { two_step_supported_auth_types: [ 'backup' ] } );
	} );

	afterEach( () => {
		globalThis.fetch = originalFetch;
	} );

	it( 'waits for a click when this browser did not request the link', async () => {
		renderForm();

		const button = screen.getByRole( 'button', { name: 'Continue to WordPress.com' } );
		expect( button ).toBeVisible();
		expect( globalThis.fetch ).not.toHaveBeenCalled();

		await userEvent.click( button );

		expect( globalThis.fetch ).toHaveBeenCalledTimes( 1 );
	} );

	it( 'warns a signed-in user that continuing switches accounts', () => {
		renderForm( { initialState: { currentUser: { id: 1, user: { ID: 1, username: 'alice' } } } } );

		expect( screen.getByText( /You are already logged in as user: alice/ ) ).toBeVisible();
	} );

	it( 'logs in without a click only once per request', () => {
		rememberRequestedLink( 'user@example.com' );

		renderForm();

		expect( globalThis.fetch ).toHaveBeenCalledTimes( 1 );
		expect( wasLinkRequested( 'user@example.com' ) ).toBe( false );
	} );

	it( 'sends the link email with the authentication request', () => {
		rememberRequestedLink( 'user@example.com' );

		renderForm();

		const body = new URLSearchParams( globalThis.fetch.mock.calls[ 0 ][ 1 ].body );
		expect( body.get( 'email' ) ).toBe( 'user@example.com' );
	} );
} );
