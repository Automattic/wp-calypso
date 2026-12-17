/**
 * @vitest-environment jsdom
 */
import { screen } from '@testing-library/react';
import loginReducer from 'calypso/state/login/reducer';
import { renderWithProvider } from 'calypso/test-helpers/testing-library';
import SocialConnectPrompt from '../social-connect-prompt';

const render = ( socialAccountLink ) =>
	renderWithProvider( <SocialConnectPrompt onSuccess={ () => {} } />, {
		initialState: { login: { socialAccountLink } },
		reducers: { login: loginReducer },
	} );

describe( 'SocialConnectPrompt', () => {
	it( 'names the social account that will be connected', () => {
		render( {
			isLinking: true,
			email: 'user@example.com',
			authInfo: { service: 'google', access_token: 'access', id_token: 'id' },
		} );

		expect(
			screen.getByText(
				/Connect your WordPress\.com account to the Google account user@example\.com\./
			)
		).toBeVisible();
	} );
} );
