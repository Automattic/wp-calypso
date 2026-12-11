/**
 * @vitest-environment jsdom
 */
import config from '@automattic/calypso-config';
import { screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { vi } from 'vitest';
import { createAccount } from 'calypso/lib/signup/api/account';
import loginReducer from 'calypso/state/login/reducer';
import { postLoginRequest } from 'calypso/state/login/utils';
import routeReducer from 'calypso/state/route/reducer';
import { renderWithProvider } from 'calypso/test-helpers/testing-library';
import UserStep from '..';

vi.mock( 'calypso/blocks/login/blackbox-challenge' );
vi.mock( 'calypso/blocks/login/utils/get-blackbox-session-id', () => ( {
	getBlackboxSessionId: vi.fn().mockResolvedValue( undefined ),
} ) );
vi.mock( 'calypso/lib/partner-branding', () => ( {
	usePartnerBranding: () => ( { hasCustomBranding: false, partnerConfig: null } ),
} ) );
vi.mock( 'calypso/lib/signup/api/account', () => ( { createAccount: vi.fn() } ) );
vi.mock( 'calypso/state/login/utils', async () => ( {
	...( await vi.importActual< typeof import( 'calypso/state/login/utils' ) >(
		'calypso/state/login/utils'
	) ),
	postLoginRequest: vi.fn(),
} ) );

const SOMEONE_ELSES_TOKEN = 'token-from-another-account';
const EXCHANGED_TOKEN = 'token-exchanged-for-the-code';

describe( 'User step opened from a link that carries social login details', () => {
	const originalIsEnabled = config.isEnabled;

	const renderFromLink = ( {
		query,
		hash = '',
	}: {
		query: Record< string, string >;
		hash?: string;
	} ) => {
		window.location.hash = hash;

		return renderWithProvider(
			<MemoryRouter initialEntries={ [ `/onboarding/user?${ new URLSearchParams( query ) }` ] }>
				<UserStep flow="onboarding" stepName="user" navigation={ { submit: vi.fn() } } />
			</MemoryRouter>,
			{
				reducers: { login: loginReducer, route: routeReducer },
				initialState: { route: { query: { initial: query, current: query, previous: false } } },
			}
		);
	};

	beforeEach( () => {
		vi.mocked( createAccount ).mockReset();
		vi.mocked( createAccount ).mockResolvedValue( { error: 'not-used' } as never );
		vi.mocked( postLoginRequest ).mockReset();
		vi.mocked( postLoginRequest ).mockResolvedValue( {
			body: { data: { access_token: EXCHANGED_TOKEN } },
		} );
		vi.spyOn( config, 'isEnabled' ).mockImplementation( ( flag ) =>
			flag === 'sign-in-with-paypal' ? true : originalIsEnabled( flag )
		);
	} );

	afterEach( () => {
		window.location.hash = '';
		vi.restoreAllMocks();
	} );

	it.each( [
		[ 'github', 'google_oauth_client_id' ],
		[ 'github', 'apple_oauth_client_id' ],
		[ 'github', 'facebook_app_id' ],
		[ 'paypal', 'google_oauth_client_id' ],
	] )(
		'does not create or log in to an account with a %s access token from the URL fragment (client_id: %s)',
		async ( service, clientIdKey ) => {
			const hash = new URLSearchParams( {
				client_id: config( clientIdKey ),
				access_token: SOMEONE_ELSES_TOKEN,
			} );
			renderFromLink( { query: { service }, hash: `#${ hash }` } );

			expect( await screen.findByText( /Continue with GitHub/i ) ).toBeVisible();
			// Give mount effects and their promises time to run before checking that nothing was sent.
			await new Promise( ( resolve ) => setTimeout( resolve, 0 ) );

			expect( createAccount ).not.toHaveBeenCalled();
		}
	);

	it.each( [ 'github', 'paypal' ] )(
		'signs up with the token exchanged for the code and state a %s redirect returns',
		async ( service ) => {
			renderFromLink( { query: { service, code: 'auth-code', state: 'auth-state' } } );

			await waitFor( () =>
				expect( createAccount ).toHaveBeenCalledWith(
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
