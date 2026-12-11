/**
 * @vitest-environment jsdom
 */
import config from '@automattic/calypso-config';
import { screen } from '@testing-library/react';
import nock from 'nock';
import { vi } from 'vitest';
import WPLogin from 'calypso/login/wp-login';
import loginReducer from 'calypso/state/login/reducer';
import oauth2ClientsReducer from 'calypso/state/oauth2-clients/reducer';
import { renderWithProvider } from 'calypso/test-helpers/testing-library';

vi.mock( 'calypso/blocks/login/two-factor-authentication/two-factor-content', () => ( {
	default: () => null,
} ) );
vi.mock( 'calypso/components/data/document-head', () => ( { default: () => null } ) );
vi.mock( 'calypso/components/locale-suggestions', () => ( { default: () => null } ) );

const claimPath = '/checkout/gift/claim/123/a1B2c3';
const giftSubHeading = 'Log in to your WordPress.com account to claim your gift.';

const renderLogin = ( { query = {}, twoFactorAuthType, signupUrl } = {} ) => {
	const path = twoFactorAuthType ? `/log-in/${ twoFactorAuthType }` : '/log-in';
	const search = new URLSearchParams( query ).toString();
	return renderWithProvider(
		<WPLogin
			isJetpack={ false }
			locale="en"
			path={ path }
			twoFactorAuthType={ twoFactorAuthType }
			signupUrl={ signupUrl }
		/>,
		{
			initialPath: ( search ? `${ path }?${ search }` : path ).slice( 1 ),
			reducers: { login: loginReducer, oauth2Clients: oauth2ClientsReducer },
			initialState: twoFactorAuthType
				? {
						login: {
							twoFactorAuth: {
								user_id: 123456,
								two_step_supported_auth_types: [ 'authenticator' ],
								two_step_nonce_authenticator: 'a-nonce',
							},
						},
					}
				: {},
		}
	);
};

const mockGift = () =>
	nock( 'https://public-api.wordpress.com' )
		.get( '/wpcom/v2/gifts/123/claim' )
		.query( { key: 'a1B2c3' } )
		.reply( 200, {
			buyer_name: 'Grace',
			recipient_name: 'Ada',
			message: '',
			product_slug: 'value_bundle',
			product_name: 'WordPress.com Premium',
			is_claimed: false,
		} );

describe( 'Login for a gift claim', () => {
	const originalIsEnabled = config.isEnabled;

	beforeEach( () => {
		vi.spyOn( config, 'isEnabled' ).mockImplementation( ( flag ) =>
			flag === 'checkout/wpcom-gift' ? true : originalIsEnabled( flag )
		);
	} );

	afterEach( () => {
		nock.cleanAll();
		vi.restoreAllMocks();
	} );

	test( 'renders the gift banner, subheading, and signup link, and drops subheading on 2FA', async () => {
		mockGift();
		const signupUrl =
			'/start/account?redirect_to=%2Fcheckout%2Fgift%2Fclaim%2F123%2Fa1B2c3&ref=gift-claim';
		const { container, unmount } = renderLogin( {
			query: { redirect_to: window.location.origin + claimPath, signup_url: signupUrl },
			signupUrl,
		} );

		expect( await screen.findByText( /WordPress\.com Premium, 1 year from Grace/ ) ).toBeVisible();
		expect(
			container.querySelector( '.wp-login__one-login-layout-heading-subtext' )
		).toHaveTextContent( giftSubHeading );
		expect( screen.getAllByRole( 'link', { name: 'Create an account' } )[ 0 ] ).toHaveAttribute(
			'href',
			window.location.origin + signupUrl
		);
		unmount();

		mockGift();
		renderLogin( { query: { redirect_to: claimPath }, twoFactorAuthType: 'authenticator' } );
		expect( await screen.findByText( /WordPress\.com Premium, 1 year from Grace/ ) ).toBeVisible();
		expect( screen.queryByText( giftSubHeading ) ).not.toBeInTheDocument();
	} );

	test.each( [
		[ 'external redirect', { redirect_to: 'https://gifts.example.org' + claimPath }, true ],
		[ 'non-gift redirect', { redirect_to: '/gift/123' }, true ],
		[ 'disabled feature flag', { redirect_to: claimPath }, false ],
	] )( 'leaves login alone for %s', ( _, query, enabled ) => {
		vi.spyOn( config, 'isEnabled' ).mockImplementation( ( flag ) =>
			flag === 'checkout/wpcom-gift' ? enabled : originalIsEnabled( flag )
		);
		renderLogin( { query } );
		expect( screen.queryByText( giftSubHeading ) ).not.toBeInTheDocument();
		expect( screen.queryByText( /Gift attached/ ) ).not.toBeInTheDocument();
	} );
} );
