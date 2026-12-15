/**
 * @vitest-environment jsdom
 */
import config from '@automattic/calypso-config';
import { browserLocation } from '@automattic/calypso-url';
import { act, screen } from '@testing-library/react';
import { applyMiddleware, createStore } from 'redux';
import { thunk } from 'redux-thunk';
import { vi } from 'vitest';
import {
	CLAUDE_CONNECTOR_REDIRECT_KEY,
	resetClaudeConnectorAutoStart,
} from 'calypso/blocks/login/utils/claude-connector';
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
	'https://public-api.wordpress.com/oauth2-1/authorize?client_id=99&idp_hint=claude&redirect_uri=https%3A%2F%2Fclaude.ai%2Fapi%2Fmcp%2Fauth_callback&response_type=code&state=oauth-state';

function errorResponse( status, data ) {
	return {
		ok: false,
		status,
		text: async () => JSON.stringify( { success: false, data } ),
	};
}

describe( 'Login page heading for a Claude account link', () => {
	const originalFetch = window.fetch;
	let loginError;
	const originalScrollTo = window.scrollTo;

	beforeAll( () => {
		config.disable( 'blackbox' );
	} );

	beforeEach( () => {
		window.scrollTo = vi.fn();
		window.sessionStorage.setItem( 'login_redirect_to', CONNECTOR_REDIRECT );
		window.sessionStorage.setItem( CLAUDE_CONNECTOR_REDIRECT_KEY, CONNECTOR_REDIRECT );
		loginError = [
			409,
			{
				email: 'existing@example.com',
				errors: [ { code: 'user_exists', message: 'User already exists' } ],
			},
		];
		// The callback exchanges the Claude code, then the social login answers with an error.
		window.fetch = vi.fn( async ( url ) => {
			if ( url.includes( 'action=exchange-social-auth-code' ) ) {
				return { ok: true, json: async () => ( { success: true, data: { access_token: 'G' } } ) };
			}
			if ( url.includes( 'action=social-login-endpoint' ) ) {
				return errorResponse( ...loginError );
			}
			return errorResponse( 500, { errors: [ { code: 'unexpected', message: url } ] } );
		} );
	} );

	afterEach( () => {
		window.fetch = originalFetch;
		window.scrollTo = originalScrollTo;
		window.sessionStorage.clear();
	} );

	function renderPage( path, query, socialService ) {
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
			<WPLogin isJetpack={ false } locale="en" path={ path } socialService={ socialService } />,
			{ store }
		);
		return store;
	}

	const renderCallback = () =>
		renderPage(
			'/log-in/claude/callback',
			{ service: 'claude', code: 'HC', state: 'SS' },
			'claude'
		);

	// Catches the login page's heading, second copy of the terms and signup links around the loader.
	test( 'only says it is going to Claude while a connector request starts it', () => {
		resetClaudeConnectorAutoStart();
		const replace = vi.spyOn( browserLocation, 'replace' ).mockImplementation( () => {} );

		renderPage( '/log-in', { redirect_to: CONNECTOR_REDIRECT } );

		expect( replace ).toHaveBeenCalledTimes( 1 );
		expect( screen.getByRole( 'heading', { name: 'Taking you to Claude…' } ) ).toBeVisible();
		expect( screen.getByRole( 'status' ) ).toBeVisible();
		expect( screen.getAllByText( /By continuing with any of the options/ ) ).toHaveLength( 1 );
		expect( screen.queryByRole( 'link', { name: 'Create an account' } ) ).not.toBeInTheDocument();

		replace.mockRestore();
		resetClaudeConnectorAutoStart();
	} );

	// Catches the whole login form flashing while Claude's code is exchanged, and a loader that
	// never gives way to the form when the exchange fails.
	test( 'shows a loader until the exchange is over, then the form when it failed', async () => {
		window.sessionStorage.clear();
		let failExchange;
		window.fetch = vi.fn(
			() =>
				new Promise( ( resolve ) => {
					failExchange = () =>
						resolve(
							errorResponse( 400, { errors: [ { code: 'expired', message: 'Expired' } ] } )
						);
				} )
		);

		renderCallback();

		expect( screen.getByRole( 'heading', { name: 'Continuing with Claude…' } ) ).toBeVisible();
		expect( screen.getByRole( 'status' ) ).toBeVisible();
		expect( screen.queryByRole( 'button' ) ).not.toBeInTheDocument();
		expect( screen.queryByRole( 'textbox' ) ).not.toBeInTheDocument();
		expect( screen.queryByRole( 'link', { name: 'Create an account' } ) ).not.toBeInTheDocument();

		await act( async () => failExchange() );

		expect( await screen.findByRole( 'button', { name: 'Continue with Claude' } ) ).toBeVisible();
		expect( screen.getByRole( 'heading', { name: 'Log in to WordPress.com' } ) ).toBeVisible();
		expect( screen.queryByRole( 'status' ) ).not.toBeInTheDocument();
		expect( window.fetch ).toHaveBeenCalledTimes( 1 );
	} );

	// Catches the page keeping "Log in to WordPress.com" and the social-buttons terms above the
	// focused link screen once the callback reports user_exists.
	test( 'asks to connect Claude and names the existing account once the callback finds it', async () => {
		renderCallback();

		await screen.findByRole( 'button', { name: 'Email me a code' } );

		expect(
			screen.getByRole( 'heading', { name: 'Connect Claude to your WordPress.com account' } )
		).toBeVisible();
		expect( screen.getByText( /Confirm it’s you to connect Claude/ ) ).toBeVisible();
		expect( screen.getByText( 'existing@example.com' ) ).toBeVisible();
		expect( screen.queryByText( /By continuing with any of the options/ ) ).not.toBeInTheDocument();
	} );

	// Catches the page putting "Log in to WordPress.com" back on any store update.
	test( 'names the Claude email when no account has it, and keeps that heading', async () => {
		loginError = [
			400,
			{
				email: 'claude-email@example.com',
				errors: [ { code: 'unknown_user', message: 'No such user' } ],
			},
		];
		const store = renderCallback();

		await screen.findByRole( 'button', { name: 'I already have an account' } );
		act( () => {
			store.dispatch( { type: 'UNRELATED_UPDATE' } );
			store.dispatch( setRoute( '/log-in/claude/callback', store.getState().route.query.current ) );
		} );

		expect( screen.getByRole( 'heading', { name: 'Create an account or log in' } ) ).toBeVisible();
		expect( screen.getByText( 'claude-email@example.com' ) ).toBeVisible();
		expect( screen.getByText( /By continuing with any of the options/ ) ).toBeVisible();
	} );
} );
