/**
 * @vitest-environment jsdom
 */
import config from '@automattic/calypso-config';
import { screen } from '@testing-library/react';
import { applyMiddleware, createStore } from 'redux';
import { thunk } from 'redux-thunk';
import { vi } from 'vitest';
import { CLAUDE_CONNECTOR_REDIRECT_KEY } from 'calypso/blocks/login/utils/claude-connector';
import WPLogin from 'calypso/login/wp-login';
import loginReducer from 'calypso/state/login/reducer';
import noticesReducer from 'calypso/state/notices/reducer';
import oauth2ClientsReducer from 'calypso/state/oauth2-clients/reducer';
import initialReducer from 'calypso/state/reducer';
import { setRoute } from 'calypso/state/route/actions';
import routeReducer from 'calypso/state/route/reducer';
import { renderWithProvider } from 'calypso/test-helpers/testing-library';

const mockFlags = vi.hoisted( () => ( { claude: true } ) );

vi.mock( '@automattic/calypso-config', async ( importOriginal ) => {
	const actual = await importOriginal();
	const isEnabled = ( flag ) =>
		flag === 'sign-in-with-claude' ? mockFlags.claude : actual.isEnabled( flag );
	const mocked = Object.assign( ( key ) => actual.default( key ), actual.default, { isEnabled } );
	return { ...actual, default: mocked, isEnabled };
} );
vi.mock( 'calypso/blocks/login/utils/get-blackbox-session-id', () => ( {
	getBlackboxSessionId: vi.fn().mockResolvedValue( undefined ),
} ) );
vi.mock( 'calypso/blocks/login/blackbox-challenge' );
vi.mock( 'calypso/components/async-load', () => ( { default: () => null } ) );
vi.mock( 'calypso/components/data/document-head', () => ( { default: () => null } ) );
vi.mock( 'calypso/components/locale-suggestions', () => ( { default: () => null } ) );

const CONNECTOR_REDIRECT =
	'https://public-api.wordpress.com/oauth2-1/authorize?client_id=99&idp_hint=claude&response_type=code&state=oauth-state';

function errorResponse( status, data ) {
	return {
		ok: false,
		status,
		text: async () => JSON.stringify( { success: false, data } ),
	};
}

describe( 'Login page heading for a Claude account link', () => {
	const originalFetch = window.fetch;
	const originalScrollTo = window.scrollTo;

	beforeAll( () => {
		config.disable( 'blackbox' );
	} );

	beforeEach( () => {
		window.scrollTo = vi.fn();
		window.sessionStorage.setItem( 'login_redirect_to', CONNECTOR_REDIRECT );
		window.sessionStorage.setItem( CLAUDE_CONNECTOR_REDIRECT_KEY, CONNECTOR_REDIRECT );
		// The callback exchanges the Claude code, then the social login finds an unlinked account.
		window.fetch = vi.fn( async ( url ) => {
			if ( url.includes( 'action=exchange-social-auth-code' ) ) {
				return { ok: true, json: async () => ( { success: true, data: { access_token: 'G' } } ) };
			}
			if ( url.includes( 'action=social-login-endpoint' ) ) {
				return errorResponse( 409, {
					email: 'existing@example.com',
					errors: [ { code: 'user_exists', message: 'User already exists' } ],
				} );
			}
			return errorResponse( 500, { errors: [ { code: 'unexpected', message: url } ] } );
		} );
	} );

	afterEach( () => {
		window.fetch = originalFetch;
		window.scrollTo = originalScrollTo;
		window.sessionStorage.clear();
	} );

	// Catches the page keeping "Log in to WordPress.com" and the social-buttons terms above the
	// focused link screen once the callback reports user_exists.
	test( 'asks to connect Claude and names the existing account once the callback finds it', async () => {
		const path = '/log-in/claude/callback';
		const query = { service: 'claude', code: 'HC', state: 'SS' };
		const store = createStore(
			initialReducer
				.addReducer( [ 'login' ], loginReducer )
				.addReducer( [ 'oauth2Clients' ], oauth2ClientsReducer )
				.addReducer( [ 'route' ], routeReducer )
				.addReducer( [ 'notices' ], noticesReducer ),
			{},
			applyMiddleware( thunk )
		);
		store.dispatch( setRoute( path, query ) );

		renderWithProvider(
			<WPLogin isJetpack={ false } locale="en" path={ path } socialService="claude" />,
			{ store }
		);

		await screen.findByRole( 'button', { name: 'Email me a code' } );

		expect(
			screen.getByRole( 'heading', { name: 'Connect Claude to your WordPress.com account' } )
		).toBeVisible();
		expect( screen.getByText( /Confirm it’s you to connect Claude/ ) ).toBeVisible();
		expect( screen.getByText( 'existing@example.com' ) ).toBeVisible();
		expect( screen.queryByText( /By continuing with any of the options/ ) ).not.toBeInTheDocument();
	} );
} );
