/**
 * @vitest-environment jsdom
 */
import config from '@automattic/calypso-config';
import { screen, waitFor } from '@testing-library/react';
import { vi } from 'vitest';
import loginReducer from 'calypso/state/login/reducer';
import { postLoginRequest } from 'calypso/state/login/utils';
import uiReducer from 'calypso/state/ui/reducer';
import { renderWithProvider } from 'calypso/test-helpers/testing-library';
import UserStep from '../';

vi.mock( 'calypso/state/login/utils', async () => ( {
	...( await vi.importActual( 'calypso/state/login/utils' ) ),
	postLoginRequest: vi.fn(),
} ) );

const SOMEONE_ELSES_TOKEN = 'token-from-another-account';
const EXCHANGED_TOKEN = 'token-exchanged-for-the-code';

describe( 'User step opened from a link that carries social login details', () => {
	const originalIsEnabled = config.isEnabled;

	const renderFromLink = ( { query, hash } ) =>
		renderWithProvider(
			<UserStep
				flowName="onboarding"
				stepName="user-social"
				isSocialFirst
				isSocialSignupEnabled
				goToNextStep={ vi.fn() }
				initialContext={ { canonicalPath: '/start/user', query, hash } }
			/>,
			{
				initialPath: `/start/user?${ new URLSearchParams( query ) }`,
				reducers: { login: loginReducer, ui: uiReducer },
			}
		);

	beforeEach( () => {
		vi.mocked( postLoginRequest ).mockReset();
		vi.mocked( postLoginRequest ).mockImplementation( async ( action ) => ( {
			body: {
				data: action === 'exchange-social-auth-code' ? { access_token: EXCHANGED_TOKEN } : {},
			},
		} ) );
		vi.spyOn( config, 'isEnabled' ).mockImplementation( ( flag ) =>
			flag === 'sign-in-with-paypal' ? true : originalIsEnabled( flag )
		);
	} );

	afterEach( () => {
		vi.restoreAllMocks();
	} );

	test.each( [
		[ 'github', 'google_oauth_client_id' ],
		[ 'github', 'apple_oauth_client_id' ],
		[ 'github', 'facebook_app_id' ],
		[ 'paypal', 'google_oauth_client_id' ],
	] )(
		'does not log in with a %s access token from the URL fragment (client_id: %s)',
		async ( service, clientIdKey ) => {
			renderFromLink( {
				query: { service },
				hash: { client_id: config( clientIdKey ), access_token: SOMEONE_ELSES_TOKEN },
			} );

			expect( await screen.findByText( /Continue with GitHub/i ) ).toBeVisible();
			// Give mount effects and their promises time to run before checking that nothing was sent.
			await new Promise( ( resolve ) => setTimeout( resolve, 0 ) );

			expect( postLoginRequest ).not.toHaveBeenCalled();
		}
	);

	test.each( [ 'github', 'paypal' ] )(
		'logs in with the token exchanged for the code and state a %s redirect returns',
		async ( service ) => {
			renderFromLink( { query: { service, code: 'auth-code', state: 'auth-state' } } );

			await waitFor( () =>
				expect( postLoginRequest ).toHaveBeenCalledWith(
					'social-login-endpoint',
					expect.objectContaining( { service, access_token: EXCHANGED_TOKEN } )
				)
			);
			expect( postLoginRequest ).toHaveBeenCalledWith(
				'exchange-social-auth-code',
				expect.objectContaining( { service, auth_code: 'auth-code', state: 'auth-state' } )
			);
		}
	);
} );
