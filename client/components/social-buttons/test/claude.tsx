/**
 * @vitest-environment jsdom
 */
import { recordTracksEvent } from '@automattic/calypso-analytics';
import { browserLocation } from '@automattic/calypso-url';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { applyMiddleware, createStore, Middleware } from 'redux';
import { thunk } from 'redux-thunk';
import { vi } from 'vitest';
import {
	ClaudeSocialButton,
	GithubSocialButton,
	PayPalSocialButton,
} from 'calypso/components/social-buttons';
import { getRedirectUri, SocialService } from 'calypso/components/social-buttons/utils';
import loginReducer from 'calypso/state/login/reducer';
import { postLoginRequest } from 'calypso/state/login/utils';
import noticesReducer from 'calypso/state/notices/reducer';
import initialReducer from 'calypso/state/reducer';
import routeReducer from 'calypso/state/route/reducer';
import { renderWithProvider } from 'calypso/test-helpers/testing-library';
import type { AppState } from 'calypso/types';

vi.mock( '@automattic/calypso-analytics', async ( importOriginal ) => ( {
	...( await importOriginal< typeof import( '@automattic/calypso-analytics' ) >() ),
	recordTracksEvent: vi.fn(),
} ) );
vi.mock( '@automattic/calypso-config', () => {
	const config = Object.assign(
		( key: string ) =>
			(
				( { wpcom_signup_id: 'test-id', wpcom_signup_key: 'test-key' } ) as Record< string, string >
			 )[ key ],
		{ isEnabled: () => false }
	);
	return { default: config, isEnabled: config.isEnabled };
} );
vi.mock( 'calypso/state/login/utils', async ( importOriginal ) => ( {
	...( await importOriginal< typeof import( 'calypso/state/login/utils' ) >() ),
	postLoginRequest: vi.fn(),
} ) );

const GENERIC_NOTICE = 'Something went wrong when trying to connect with Claude. Please try again.';
const EXCHANGE_RESPONSE = {
	body: { success: true, data: { access_token: 'GRANT', wpcom_user_id: null } },
};

const exchangeFailure = ( code: string, message: unknown = 'SERVER-SAYS' ) => ( {
	status: 400,
	response: { body: { success: false, data: { errors: [ { code, message } ] } } },
} );

function stubLocation() {
	jsdom.reconfigure( { url: 'https://wordpress.com/log-in' } );
	return vi.spyOn( browserLocation, 'assign' ).mockImplementation( () => {} );
}

function createTestStore( query: Record< string, string > = {} ) {
	const actions: unknown[] = [];
	const capture: Middleware = () => ( next ) => ( action ) => {
		actions.push( action );
		return next( action );
	};
	const reducer = initialReducer.addReducer!( [ 'login' ], loginReducer ).addReducer!(
		[ 'route' ],
		routeReducer
	).addReducer!( [ 'notices' ], noticesReducer );
	const store = createStore(
		reducer,
		{ route: { query: { initial: query, current: query } } } as object,
		applyMiddleware( thunk, capture )
	);
	const notices = () =>
		Object.values(
			( store.getState() as unknown as { notices: { items: object } } ).notices.items
		).map( ( notice ) => ( notice as { text: string } ).text );

	return { store, actions, notices };
}

function renderClaude( query: Record< string, string > = {} ) {
	const responseHandler = vi.fn();
	const testStore = createTestStore( query );
	renderWithProvider( <ClaudeSocialButton isLogin responseHandler={ responseHandler } />, {
		store: testStore.store,
	} );
	return { ...testStore, responseHandler };
}

describe( 'ClaudeSocialButton', () => {
	beforeEach( () => {
		vi.clearAllMocks();
		vi.mocked( postLoginRequest ).mockResolvedValue( EXCHANGE_RESPONSE as never );
	} );

	afterEach( () => {
		jsdom.reconfigure( { url: 'https://example.com/' } );
		window.sessionStorage.clear();
		window.localStorage.clear();
		vi.restoreAllMocks();
	} );

	test( 'sets the Claude start URL with an encoded redirect_uri', async () => {
		const assign = stubLocation();
		renderClaude();

		await userEvent.click( screen.getByRole( 'button', { name: 'Continue with Claude' } ) );

		expect( assign ).toHaveBeenLastCalledWith(
			'https://public-api.wordpress.com/wpcom/v2/social-oidc/claude/app-authorize?redirect_uri=https%3A%2F%2Fwordpress.com%2Flog-in%2Fclaude%2Fcallback&ux_mode=redirect'
		);
	} );

	test( 'calls onClick before starting the Claude flow', async () => {
		const assign = stubLocation();
		const navigationsAtClick: number[] = [];
		renderWithProvider(
			<ClaudeSocialButton
				isLogin
				responseHandler={ vi.fn() }
				onClick={ () => navigationsAtClick.push( assign.mock.calls.length ) }
			/>,
			{ store: createTestStore().store }
		);

		await userEvent.click( screen.getByRole( 'button' ) );

		expect( navigationsAtClick ).toEqual( [ 0 ] );
		expect( assign ).toHaveBeenCalledExactlyOnceWith(
			expect.stringContaining( '/social-oidc/claude/app-authorize' )
		);
	} );

	test( 'uses the ai-site-builder signup return for Claude like PayPal', () => {
		stubLocation();
		const state = { signup: { flow: { currentFlowName: 'ai-site-builder' } } };

		expect( getRedirectUri( 'claude', state as unknown as AppState, false ) ).toBe(
			'https://wordpress.com/setup/ai-site-builder/user'
		);
	} );

	// `/start/user` falls through to onboarding, so only Claude returns to the account flow.
	test.each< [ SocialService, string ] >( [
		[ 'claude', 'https://wordpress.com/start/account' ],
		[ 'github', 'https://wordpress.com/start/user' ],
	] )( 'returns a %s signup from the account flow to %s', ( service, expected ) => {
		stubLocation();
		const state = { signup: { flow: { currentFlowName: 'account' } } };

		expect( getRedirectUri( service, state as unknown as AppState, false ) ).toBe( expected );
	} );

	test( 'exchanges a Claude handoff code once', async () => {
		const { responseHandler } = renderClaude( { service: 'claude', code: 'HC', state: 'SS' } );

		await waitFor( () => expect( responseHandler ).toHaveBeenCalled() );

		expect( vi.mocked( postLoginRequest ).mock.calls ).toEqual( [
			[
				'exchange-social-auth-code',
				{
					service: 'claude',
					auth_code: 'HC',
					state: 'SS',
					client_id: 'test-id',
					client_secret: 'test-key',
				},
			],
		] );
	} );

	test( 'passes the grant from a real exchange response to the response handler', async () => {
		const { responseHandler } = renderClaude( { service: 'claude', code: 'HC', state: 'SS' } );

		await waitFor( () =>
			expect( responseHandler ).toHaveBeenCalledWith( { access_token: 'GRANT', service: 'claude' } )
		);
	} );

	test( 'shows the generic notice on a Claude error return', () => {
		const { notices } = renderClaude( { service: 'claude', error: 'access_denied' } );

		expect( notices() ).toEqual( [ GENERIC_NOTICE ] );
		expect( postLoginRequest ).not.toHaveBeenCalled();
	} );

	test( 'ignores a Claude return with no code or error', () => {
		const { notices } = renderClaude( { service: 'claude' } );

		expect( screen.getByRole( 'button' ) ).toBeVisible();
		expect( notices() ).toEqual( [] );
		expect( postLoginRequest ).not.toHaveBeenCalled();
	} );

	test( 'shows the server message for invalid_auth_code', async () => {
		vi.mocked( postLoginRequest ).mockRejectedValue( exchangeFailure( 'invalid_auth_code' ) );
		const { notices, responseHandler } = renderClaude( {
			service: 'claude',
			code: 'HC',
			state: 'SS',
		} );

		await waitFor( () => expect( notices() ).toEqual( [ 'SERVER-SAYS' ] ) );
		expect( responseHandler ).not.toHaveBeenCalled();
	} );

	test( 'shows the generic notice when the server message is not text', async () => {
		vi.mocked( postLoginRequest ).mockRejectedValue(
			exchangeFailure( 'invalid_auth_code', { detail: 'SERVER-SAYS' } )
		);
		const { notices } = renderClaude( { service: 'claude', code: 'HC', state: 'SS' } );

		await waitFor( () =>
			expect( notices() ).toEqual( [ expect.stringContaining( 'connect with Claude' ) ] )
		);
	} );

	test.each( [
		[ 'claude', 'invalid_nonce', ClaudeSocialButton, 'Claude' ],
		[ 'paypal', 'invalid_auth_code', PayPalSocialButton, 'PayPal' ],
	] )(
		'keeps the generic notice for a %s %s failure',
		async ( service, code, ButtonComponent, label ) => {
			vi.mocked( postLoginRequest ).mockRejectedValue( exchangeFailure( code ) );
			const { store, notices } = createTestStore( { service, code: 'HC', state: 'SS' } );
			renderWithProvider( <ButtonComponent isLogin responseHandler={ vi.fn() } />, { store } );

			await waitFor( () =>
				expect( notices() ).toEqual( [ expect.stringContaining( `connect with ${ label }` ) ] )
			);
		}
	);

	test( 'does not leak the handoff code, state or grant', async () => {
		const consoleSpies = ( [ 'log', 'info', 'warn', 'error', 'debug' ] as const ).map( ( method ) =>
			vi.spyOn( console, method )
		);
		vi.mocked( postLoginRequest ).mockResolvedValue( {
			body: { success: true, data: { access_token: 'GRANT-MARKER', wpcom_user_id: null } },
		} as never );
		const { actions, responseHandler } = renderClaude( {
			service: 'claude',
			code: 'HC-MARKER',
			state: 'SS-MARKER',
		} );

		await waitFor( () => expect( responseHandler ).toHaveBeenCalled() );

		const tracked = actions.filter( ( action ) => JSON.stringify( action ).includes( 'calypso_' ) );
		expect( tracked.length ).toBeGreaterThan( 0 );
		const sinks = JSON.stringify( [
			tracked,
			vi.mocked( recordTracksEvent ).mock.calls,
			consoleSpies.map( ( spy ) => spy.mock.calls.map( String ) ),
			Object.entries( window.sessionStorage ),
			Object.entries( window.localStorage ),
		] );
		expect( sinks ).not.toMatch( /(HC|SS|GRANT)-MARKER/ );
	} );

	test( 'keeps the PayPal and GitHub start URLs unchanged', async () => {
		const assign = stubLocation();
		const { store } = createTestStore();
		renderWithProvider(
			<>
				<PayPalSocialButton isLogin responseHandler={ vi.fn() } />
				<GithubSocialButton isLogin responseHandler={ vi.fn() } />
			</>,
			{ store }
		);

		await userEvent.click( screen.getByRole( 'button', { name: 'Continue with PayPal' } ) );
		expect( assign ).toHaveBeenLastCalledWith(
			'https://public-api.wordpress.com/wpcom/v2/hosting/paypal/app-authorize?redirect_uri=https://wordpress.com/log-in/paypal/callback&ux_mode=redirect'
		);

		await userEvent.click( screen.getByRole( 'button', { name: 'Continue with GitHub' } ) );
		expect( assign ).toHaveBeenLastCalledWith(
			'https://public-api.wordpress.com/wpcom/v2/hosting/github/app-authorize?redirect_uri=https://wordpress.com/log-in/github/callback&scope=read%3Auser%2Cuser%3Aemail&ux_mode=redirect'
		);
	} );
} );
