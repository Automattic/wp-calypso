/**
 * @vitest-environment jsdom
 */
import { browserLocation } from '@automattic/calypso-url';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { takeSocialConnectHandoff } from 'calypso/lib/login/social-connect-handoff-storage';
import { renderWithProvider } from 'calypso/test-helpers/testing-library';
import { useErrorNotice } from '../use-error-notice';
import type { AccountCreateReturn } from 'calypso/lib/signup/api/type';

const userExistsError = {
	error: 'user_exists',
	message: 'User exists',
	data: { email: 'user@example.com' },
} as Error & AccountCreateReturn;

function ErrorNotice() {
	return useErrorNotice( {
		error: userExistsError,
		recentSocialAuthAttemptParams: { service: 'google', access_token: 'access', id_token: 'id' },
	} );
}

describe( 'useErrorNotice', () => {
	beforeEach( () => {
		window.sessionStorage.clear();
		window.history.replaceState( null, '', '/setup/onboarding/user' );
		vi.spyOn( browserLocation, 'assign' ).mockImplementation( () => {} );
	} );

	afterEach( () => {
		window.history.replaceState( null, '', '/' );
		vi.restoreAllMocks();
	} );

	it( 'hands the social account to the login page without putting its tokens in the URL', async () => {
		renderWithProvider( <ErrorNotice /> );

		await userEvent.click( screen.getByRole( 'link', { name: 'Log in to connect it' } ) );

		const destination = new URL(
			vi.mocked( browserLocation.assign ).mock.calls[ 0 ][ 0 ] as string,
			'https://wordpress.com'
		);
		expect( destination.pathname ).toBe( '/log-in' );
		expect( destination.searchParams.get( 'email_address' ) ).toBe( 'user@example.com' );
		expect( destination.searchParams.has( 'access_token' ) ).toBe( false );
		expect( destination.searchParams.has( 'id_token' ) ).toBe( false );
		expect( takeSocialConnectHandoff() ).toEqual( {
			email: 'user@example.com',
			service: 'google',
			access_token: 'access',
			id_token: 'id',
		} );
	} );
} );
