/**
 * @vitest-environment jsdom
 */
import { browserLocation } from '@automattic/calypso-url';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import nock from 'nock';
import { vi } from 'vitest';
import SocialLoginActionButton from 'calypso/me/social-login/action-button';
import loginReducer from 'calypso/state/login/reducer';
import routeReducer from 'calypso/state/route/reducer';
import { renderWithProvider } from 'calypso/test-helpers/testing-library';

vi.mock( 'calypso/state/current-user/actions', async ( importOriginal ) => ( {
	...( await importOriginal() ),
	fetchCurrentUser: () => ( { type: 'TEST_FETCH_CURRENT_USER' } ),
} ) );

const REDIRECT_URI = 'https://wordpress.com/me/security/social-login';
const settle = () => new Promise( ( resolve ) => setTimeout( resolve, 50 ) );

function renderButton( { query = {} } = {} ) {
	return renderWithProvider(
		<SocialLoginActionButton service="claude" isConnected={ false } redirectUri={ REDIRECT_URI } />,
		{
			initialState: { route: { query: { initial: query, current: query } } },
			reducers: { login: loginReducer, route: routeReducer },
		}
	);
}

describe( 'SocialLoginActionButton', () => {
	afterEach( () => {
		vi.restoreAllMocks();
	} );

	test( 'starts the Claude connect flow with the settings page as redirect_uri', async () => {
		const assign = vi.spyOn( browserLocation, 'assign' ).mockImplementation( () => {} );
		renderButton();

		await userEvent.click( screen.getByRole( 'button', { name: 'Connect' } ) );

		expect( assign ).toHaveBeenCalledWith(
			'https://public-api.wordpress.com/wpcom/v2/social-oidc/claude/app-authorize?redirect_uri=https%3A%2F%2Fwordpress.com%2Fme%2Fsecurity%2Fsocial-login&ux_mode=redirect'
		);
	} );

	test( 'connects Claude with the grant from the handoff exchange', async () => {
		const requests = [];
		// `connectSocialUser` first asks the API proxy for all-sites access, which has no path here.
		nock( 'https://public-api.wordpress.com' ).post( '/rest/v1.1undefined' ).reply( 200, {} );
		nock( 'https://wordpress.com' )
			.post( '/wp-login.php' )
			.query( { action: 'exchange-social-auth-code' } )
			.times( 2 )
			.reply( 200, async ( request ) => {
				const form = new URLSearchParams( await request.text() );
				requests.push( [ 'exchange', Object.fromEntries( form ) ] );
				return { success: true, data: { access_token: 'GRANT', wpcom_user_id: null } };
			} );
		nock( 'https://public-api.wordpress.com' )
			.post( '/rest/v1.1/me/social-login/connect' )
			.query( true )
			.times( 2 )
			.reply( 200, async ( request ) => {
				requests.push( [ 'connect', await request.json() ] );
				return { success: true };
			} );

		renderButton( { query: { service: 'claude', code: 'HC', state: 'SS' } } );

		await waitFor( () => expect( requests.map( ( [ name ] ) => name ) ).toContain( 'connect' ) );
		await settle();
		expect( requests ).toEqual( [
			[
				'exchange',
				expect.objectContaining( { service: 'claude', auth_code: 'HC', state: 'SS' } ),
			],
			[ 'connect', expect.objectContaining( { service: 'claude', access_token: 'GRANT' } ) ],
		] );
	} );
} );
