/**
 * @vitest-environment jsdom
 */
import { recordTracksEvent } from '@automattic/calypso-analytics';
import { browserLocation } from '@automattic/calypso-url';
import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AnyAction, applyMiddleware, createStore, Middleware } from 'redux';
import { thunk } from 'redux-thunk';
import { vi } from 'vitest';
import {
	ChatGPTSocialButton,
	ClaudeSocialButton,
	GithubSocialButton,
} from 'calypso/components/social-buttons';
import { getRedirectUri } from 'calypso/components/social-buttons/utils';
import loginReducer from 'calypso/state/login/reducer';
import { postLoginRequest } from 'calypso/state/login/utils';
import noticesReducer from 'calypso/state/notices/reducer';
import initialReducer from 'calypso/state/reducer';
import { setRoute } from 'calypso/state/route/actions';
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

const GENERIC_NOTICE =
	'Something went wrong when trying to connect with ChatGPT. Please try again.';
const EXCHANGE_RESPONSE = {
	body: { success: true, data: { access_token: 'GRANT', wpcom_user_id: null } },
};

const exchangeFailure = ( code: string, message: unknown = 'SERVER-SAYS' ) => ( {
	status: 400,
	response: { body: { success: false, data: { errors: [ { code, message } ] } } },
} );

function stubLocation( url = 'https://wordpress.com/log-in' ) {
	jsdom.reconfigure( { url } );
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

function renderChatGPT(
	query: Record< string, string > = {},
	{ onError }: { onError?: () => boolean } = {}
) {
	const responseHandler = vi.fn();
	const testStore = createTestStore( query );
	const button = (
		<ChatGPTSocialButton isLogin responseHandler={ responseHandler } onError={ onError } />
	);
	const view = renderWithProvider( button, { store: testStore.store } );
	return { ...testStore, ...view, responseHandler };
}

describe( 'ChatGPTSocialButton', () => {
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

	test( 'starts the ChatGPT redirect flow with an encoded redirect_uri', async () => {
		const assign = stubLocation();
		renderChatGPT();

		await userEvent.click( screen.getByRole( 'button', { name: 'Continue with ChatGPT' } ) );

		expect( assign ).toHaveBeenCalledWith(
			'https://public-api.wordpress.com/wpcom/v2/social-oidc/chatgpt/app-authorize?redirect_uri=https%3A%2F%2Fwordpress.com%2Flog-in%2Fchatgpt%2Fcallback&ux_mode=redirect'
		);
	} );

	test( 'marks only the ChatGPT button element with data-oai-siwc-button', () => {
		const { store } = createTestStore();
		renderWithProvider(
			<>
				<ChatGPTSocialButton isLogin responseHandler={ vi.fn() } />
				<ClaudeSocialButton isLogin responseHandler={ vi.fn() } />
			</>,
			{ store }
		);

		expect( screen.getByRole( 'button', { name: 'Continue with ChatGPT' } ) ).toHaveAttribute(
			'data-oai-siwc-button'
		);
		expect( screen.getByRole( 'button', { name: 'Continue with Claude' } ) ).not.toHaveAttribute(
			'data-oai-siwc-button'
		);
	} );

	test.each( [
		[ 'ai-site-builder', 'https://wordpress.com/setup/ai-site-builder/user' ],
		[ 'account', 'https://wordpress.com/start/account' ],
	] )( 'returns a ChatGPT signup from the %s flow to %s', ( flow, expected ) => {
		stubLocation();
		const state = { signup: { flow: { currentFlowName: flow } } };

		expect( getRedirectUri( 'chatgpt', state as unknown as AppState, false ) ).toBe( expected );
	} );

	test( 'exchanges a ChatGPT code once, even when it rerenders with a new onError', async () => {
		const responseHandler = vi.fn();
		const { store } = createTestStore( { service: 'chatgpt', code: 'HC-1', state: 'SS' } );
		const { rerender } = renderWithProvider(
			<ChatGPTSocialButton isLogin responseHandler={ responseHandler } onError={ () => false } />,
			{ store }
		);
		await waitFor( () =>
			expect( responseHandler ).toHaveBeenCalledWith( {
				access_token: 'GRANT',
				service: 'chatgpt',
			} )
		);

		rerender(
			<ChatGPTSocialButton isLogin responseHandler={ responseHandler } onError={ () => false } />
		);

		expect( vi.mocked( postLoginRequest ).mock.calls ).toEqual( [
			[
				'exchange-social-auth-code',
				{
					service: 'chatgpt',
					auth_code: 'HC-1',
					state: 'SS',
					client_id: 'test-id',
					client_secret: 'test-key',
				},
			],
		] );
	} );

	test( 'does not exchange a code that came back with an error', () => {
		const { notices } = renderChatGPT( {
			service: 'chatgpt',
			code: 'HC-3',
			state: 'SS',
			error: 'access_denied',
		} );

		expect( postLoginRequest ).not.toHaveBeenCalled();
		expect( notices() ).toEqual( [ GENERIC_NOTICE ] );
	} );

	test( 'does not exchange a code without the signed state', () => {
		const { notices } = renderChatGPT( { service: 'chatgpt', code: 'HC-4' } );

		expect( postLoginRequest ).not.toHaveBeenCalled();
		expect( notices() ).toEqual( [ GENERIC_NOTICE ] );
	} );

	test( 'lets onError take over a code without the signed state', () => {
		const onError = vi.fn( () => true );
		const { notices } = renderChatGPT( { service: 'chatgpt', code: 'HC-5' }, { onError } );

		expect( onError ).toHaveBeenCalledTimes( 1 );
		expect( postLoginRequest ).not.toHaveBeenCalled();
		expect( notices() ).toEqual( [] );
	} );

	describe( 'on a callback URL', () => {
		const callbackUrl = ( query: string, pathname = '/log-in/chatgpt/callback/es' ) => {
			stubLocation( `https://wordpress.com${ pathname }?${ query }#top` );
			return vi.spyOn( window.history, 'replaceState' ).mockImplementation( () => {} );
		};

		test.each( [
			[ 'a successful exchange', null ],
			[ 'a failed exchange', 'invalid_auth_code' ],
		] )(
			'drops the code and state after %s, so a reload cannot reuse them',
			async ( _, failure ) => {
				const replaceState = callbackUrl( 'service=chatgpt&code=HC-R&state=SS&ref=lp' );
				if ( failure ) {
					vi.mocked( postLoginRequest ).mockRejectedValue( exchangeFailure( failure ) );
				}
				const code = `HC-R-${ failure ?? 'ok' }`;
				const { unmount } = renderChatGPT( { service: 'chatgpt', code, state: 'SS' } );

				await waitFor( () => expect( postLoginRequest ).toHaveBeenCalledTimes( 1 ) );
				expect( replaceState ).toHaveBeenCalledTimes( 1 );
				expect( replaceState.mock.calls[ 0 ][ 2 ] ).toBe(
					'/log-in/chatgpt/callback/es?service=chatgpt&ref=lp#top'
				);

				unmount();
				renderChatGPT( { service: 'chatgpt', code, state: 'SS' } );
				expect( postLoginRequest ).toHaveBeenCalledTimes( 1 );
			}
		);

		test( 'drops the error after a provider cancel and keeps it in the route query', () => {
			const replaceState = callbackUrl( 'service=chatgpt&error=access_denied' );
			const { store } = renderChatGPT( { service: 'chatgpt', error: 'access_denied' } );

			expect( replaceState.mock.calls.at( -1 )?.[ 2 ] ).toBe(
				'/log-in/chatgpt/callback/es?service=chatgpt#top'
			);
			// The connector tells a cancel from a failed exchange through the route query.
			expect(
				( store.getState() as unknown as { route: { query: { current: { error?: string } } } } )
					.route.query.current.error
			).toBe( 'access_denied' );
		} );

		test.each( [
			[ '/start/user', 'service=chatgpt&code=HC-SU1&state=SS&redirect_to=%2Fsites' ],
			[ '/start/account', 'service=chatgpt&code=HC-SU2&state=SS&redirect_to=%2Fsites' ],
			[
				'/setup/ai-site-builder/user',
				'service=chatgpt&code=HC-SU3&state=SS&redirect_to=%2Fsites',
			],
		] )(
			'drops the code and state on the %s signup return and keeps redirect_to',
			async ( path, query ) => {
				const replaceState = callbackUrl( query, path );
				const code = new URLSearchParams( query ).get( 'code' ) as string;
				const { store } = createTestStore( { service: 'chatgpt', code, state: 'SS' } );
				renderWithProvider( <ChatGPTSocialButton isLogin={ false } responseHandler={ vi.fn() } />, {
					store,
				} );

				await waitFor( () => expect( postLoginRequest ).toHaveBeenCalledTimes( 1 ) );
				expect( replaceState.mock.calls.at( -1 )?.[ 2 ] ).toBe(
					`${ path }?service=chatgpt&redirect_to=%2Fsites#top`
				);
			}
		);

		// Settings captures and cleans its own callback before boot.
		test( 'leaves a settings callback URL alone', async () => {
			const replaceState = callbackUrl(
				'service=chatgpt&code=HC-S&state=SS',
				'/me/security/social-login'
			);
			const { store } = createTestStore( { service: 'chatgpt', code: 'HC-S', state: 'SS' } );
			renderWithProvider( <ChatGPTSocialButton isLogin={ false } responseHandler={ vi.fn() } />, {
				store,
			} );

			await waitFor( () => expect( postLoginRequest ).toHaveBeenCalledTimes( 1 ) );
			expect( replaceState ).not.toHaveBeenCalled();
		} );

		test( "leaves another provider's signup callback URL alone", async () => {
			const replaceState = callbackUrl( 'service=github&code=GH&state=SS', '/start/user' );
			const { store } = createTestStore( { service: 'github', code: 'GH', state: 'SS' } );
			renderWithProvider( <GithubSocialButton isLogin={ false } responseHandler={ vi.fn() } />, {
				store,
			} );

			await waitFor( () => expect( postLoginRequest ).toHaveBeenCalledTimes( 1 ) );
			expect( replaceState ).not.toHaveBeenCalled();
		} );
	} );

	test( 'shows the generic notice, not the server message, when the exchange fails', async () => {
		vi.mocked( postLoginRequest ).mockRejectedValue(
			exchangeFailure( 'invalid_auth_code', 'SERVER-SAYS' )
		);
		const { notices } = renderChatGPT( { service: 'chatgpt', code: 'HC-6', state: 'SS' } );

		await waitFor( () => expect( notices() ).toEqual( [ GENERIC_NOTICE ] ) );
	} );

	test( 'does not leak the code, state or grant', async () => {
		const consoleSpies = ( [ 'log', 'info', 'warn', 'error', 'debug' ] as const ).map( ( method ) =>
			vi.spyOn( console, method )
		);
		vi.mocked( postLoginRequest ).mockResolvedValue( {
			body: { success: true, data: { access_token: 'GRANT-MARKER', wpcom_user_id: null } },
		} as never );
		const { actions, responseHandler } = renderChatGPT( {
			service: 'chatgpt',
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

	// The ChatGPT guards must not make other services' exchange effect rerun on a later error.
	test( 'keeps a GitHub exchange to one call when a later route update adds an error', async () => {
		const query = { service: 'github', code: 'HC-7', state: 'SS' };
		const responseHandler = vi.fn();
		const { store } = createTestStore( query );
		renderWithProvider( <GithubSocialButton isLogin responseHandler={ responseHandler } />, {
			store,
		} );
		await waitFor( () => expect( responseHandler ).toHaveBeenCalled() );

		act( () => {
			store.dispatch(
				setRoute( '/log-in/github/callback', { ...query, error: 'access_denied' } ) as AnyAction
			);
		} );

		expect( postLoginRequest ).toHaveBeenCalledTimes( 1 );
	} );
} );
