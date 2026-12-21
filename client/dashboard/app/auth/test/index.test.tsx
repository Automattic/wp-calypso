/**
 * @vitest-environment jsdom
 */
import { randomUUID } from 'crypto';
import config from '@automattic/calypso-config';
import { captureException } from '@automattic/calypso-sentry';
import { browserLocation } from '@automattic/calypso-url';
import { focusManager, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, renderHook, screen, waitFor } from '@testing-library/react';
import nock from 'nock';
import store from 'store';
import { vi } from 'vitest';
import { bumpStat } from '../../analytics';
import { AppProvider, APP_CONTEXT_DEFAULT_CONFIG } from '../../context';
import { NavigationBlocker } from '../../navigation-blocker';
import { navigationStore } from '../../navigation-blocker/navigation-blocker-store';
import {
	AUTH_QUERY_KEY,
	AuthProvider,
	authQueryFn,
	getOAuthToken,
	logout,
	redirectAfterSessionEnd,
	requestOAuthToken,
	sessionStateQuery,
	updateCurrentUser,
	useAuth,
	useSessionStateQuery,
} from '../index';
import type { User } from '@automattic/api-core';

vi.mock( '../../analytics', async () => ( {
	...( await vi.importActual< typeof import( '../../analytics' ) >( '../../analytics' ) ),
	bumpStat: vi.fn(),
} ) );

const mockedBumpStat = vi.mocked( bumpStat );

vi.mock( '@automattic/calypso-sentry', async ( importOriginal ) => ( {
	...( await importOriginal< typeof import( '@automattic/calypso-sentry' ) >() ),
	captureException: vi.fn(),
} ) );

vi.mock( 'calypso/lib/user/store', async ( importOriginal ) => {
	const actual = await importOriginal< typeof import( 'calypso/lib/user/store' ) >();
	return { ...actual, clearStore: vi.fn( actual.clearStore ) };
} );

beforeEach( () => {
	window.sessionStorage.clear();
	vi.spyOn( browserLocation, 'assign' ).mockImplementation( () => {} );
	vi.spyOn( browserLocation, 'replace' ).mockImplementation( () => {} );
} );

afterEach( () => {
	vi.restoreAllMocks();
	window.history.replaceState( null, '', '/' );
} );

const testUser = { ID: 1, username: 'testuser', language: 'en' } as User;

function wpError( fields: { status: number; statusCode: number; error?: string } ) {
	return Object.assign( new Error( 'boom' ), fields );
}

function renderAuth( { children = <div>signed in</div> }: { children?: React.ReactNode } = {} ) {
	const queryClient = new QueryClient();
	return {
		queryClient,
		...render(
			<QueryClientProvider client={ queryClient }>
				<AppProvider config={ APP_CONTEXT_DEFAULT_CONFIG }>
					<AuthProvider>{ children }</AuthProvider>
				</AppProvider>
			</QueryClientProvider>
		),
	};
}

describe( 'authQueryFn', () => {
	afterEach( () => {
		config.disable( 'wpcom-user-bootstrap' );
		delete window.currentUser;
	} );

	test( 'requests /me once the bootstrapped user is cached', async () => {
		config.enable( 'wpcom-user-bootstrap' );
		window.currentUser = { ...testUser, two_step_enabled: false };
		const scope = nock( 'https://public-api.wordpress.com' )
			.get( '/rest/v1.1/me' )
			.query( true )
			.reply( 200, { ...testUser, two_step_enabled: true } );
		const queryClient = new QueryClient();
		await queryClient.fetchQuery( { queryKey: AUTH_QUERY_KEY, queryFn: authQueryFn } );

		await queryClient.refetchQueries( { queryKey: AUTH_QUERY_KEY } );

		expect( scope.isDone() ).toBe( true );
		expect( queryClient.getQueryData< User >( AUTH_QUERY_KEY )?.two_step_enabled ).toBe( true );
	} );
} );

describe( '<AuthProvider> stats', () => {
	beforeEach( () => {
		window.history.replaceState( null, '', '/sites' );
	} );

	afterEach( () => {
		config.disable( 'wpcom-user-bootstrap' );
		delete window.currentUser;
	} );

	test( 'bumps a success stat when the bootstrapped user is available', async () => {
		config.enable( 'wpcom-user-bootstrap' );
		window.currentUser = testUser;

		renderAuth();

		expect( await screen.findByText( 'signed in' ) ).toBeVisible();
		expect( mockedBumpStat ).toHaveBeenCalledWith( 'dashboard-auth', 'success:bootstrap' );
	} );

	test( 'bumps a bounce stat and redirects to login when the bootstrapped user is missing', async () => {
		config.enable( 'wpcom-user-bootstrap' );

		renderAuth();

		await waitFor( () =>
			expect( mockedBumpStat ).toHaveBeenCalledWith( 'dashboard-auth', 'bounce:bootstrap' )
		);
		expect( browserLocation.assign ).toHaveBeenCalledWith(
			expect.stringContaining( '/log-in?redirect_to=' )
		);
		expect( screen.queryByText( 'signed in' ) ).not.toBeInTheDocument();
	} );

	test( 'drops ChatGPT callback parameters from a settings login bounce', async () => {
		config.enable( 'wpcom-user-bootstrap' );
		const settings = 'https://example.com/me/security/social-logins';
		window.history.replaceState( null, '', settings + '?service=chatgpt&code=HC&state=SS' );
		renderAuth();
		await waitFor( () => expect( browserLocation.assign ).toHaveBeenCalled() );
		const loginUrl = String( vi.mocked( browserLocation.assign ).mock.calls[ 0 ][ 0 ] );
		expect( loginUrl.split( 'redirect_to=' )[ 1 ] ).toBe( encodeURIComponent( settings ) );
	} );

	test( 'bumps a success stat when the user is fetched from the API', async () => {
		nock( 'https://public-api.wordpress.com' )
			.get( '/rest/v1.1/me' )
			.query( true )
			.reply( 200, testUser );

		renderAuth();

		expect( await screen.findByText( 'signed in' ) ).toBeVisible();
		expect( mockedBumpStat ).toHaveBeenCalledWith( 'dashboard-auth', 'success:fetch' );
	} );

	test( 'bumps a bounce stat and redirects to login when fetching the user is unauthorized', async () => {
		nock( 'https://public-api.wordpress.com' )
			.get( '/rest/v1.1/me' )
			.query( true )
			.reply( 403, { error: 'authorization_required', message: 'User cannot access this' } );

		renderAuth();

		await waitFor( () =>
			expect( mockedBumpStat ).toHaveBeenCalledWith( 'dashboard-auth', 'bounce:unauthorized' )
		);
		expect( browserLocation.assign ).toHaveBeenCalledWith(
			expect.stringContaining( '/log-in?redirect_to=' )
		);
	} );

	test( 'does not bump a loop stat on the first bounce', async () => {
		config.enable( 'wpcom-user-bootstrap' );

		renderAuth();

		await waitFor( () =>
			expect( mockedBumpStat ).toHaveBeenCalledWith( 'dashboard-auth', 'bounce:bootstrap' )
		);
		expect( mockedBumpStat ).not.toHaveBeenCalledWith( 'dashboard-auth-loop', expect.anything() );
	} );

	test( 'bumps a loop stat with the bounce count when a bounce repeats within the loop window', async () => {
		config.enable( 'wpcom-user-bootstrap' );
		window.sessionStorage.setItem(
			'wpcom_auth_bounce_count',
			JSON.stringify( { count: 1, at: Date.now() } )
		);

		renderAuth();

		await waitFor( () =>
			expect( mockedBumpStat ).toHaveBeenCalledWith( 'dashboard-auth-loop', '2' )
		);
	} );

	test( 'caps the loop stat count', async () => {
		config.enable( 'wpcom-user-bootstrap' );
		window.sessionStorage.setItem(
			'wpcom_auth_bounce_count',
			JSON.stringify( { count: 20, at: Date.now() } )
		);

		renderAuth();

		await waitFor( () =>
			expect( mockedBumpStat ).toHaveBeenCalledWith( 'dashboard-auth-loop', '10+' )
		);
	} );

	test( 'does not bump a loop stat when the previous bounce is outside the loop window', async () => {
		config.enable( 'wpcom-user-bootstrap' );
		window.sessionStorage.setItem(
			'wpcom_auth_bounce_count',
			JSON.stringify( { count: 5, at: Date.now() - 60 * 1000 } )
		);

		renderAuth();

		await waitFor( () =>
			expect( mockedBumpStat ).toHaveBeenCalledWith( 'dashboard-auth', 'bounce:bootstrap' )
		);
		expect( mockedBumpStat ).not.toHaveBeenCalledWith( 'dashboard-auth-loop', expect.anything() );
	} );

	test( 'bumps a bounce stat when the session expires mid-app', async () => {
		config.enable( 'wpcom-user-bootstrap' );
		window.currentUser = testUser;

		const { queryClient } = renderAuth();
		expect( await screen.findByText( 'signed in' ) ).toBeVisible();

		const error = wpError( { status: 401, statusCode: 401, error: 'authorization_required' } );
		await expect(
			queryClient.fetchQuery( {
				queryKey: [ 'some-data' ],
				queryFn: () => Promise.reject( error ),
				retry: false,
			} )
		).rejects.toBe( error );

		await waitFor( () =>
			expect( mockedBumpStat ).toHaveBeenCalledWith( 'dashboard-auth', 'bounce:expired' )
		);
	} );
} );

describe( 'requestOAuthToken', () => {
	beforeEach( () => {
		// jsdom has no `crypto.randomUUID`.
		Object.defineProperty( window.crypto, 'randomUUID', {
			configurable: true,
			value: randomUUID,
		} );
		window.history.replaceState( null, '', '/overview?tab=sites' );
	} );

	afterEach( () => {
		config.disable( 'oauth' );
		delete window.isSupportSession;
	} );

	test( 'keeps only the settings path in the OAuth return URL after expiry', () => {
		config.enable( 'oauth' );
		window.history.replaceState(
			null,
			'',
			'/me/security/social-logins?service=chatgpt&code=HC&state=SS'
		);
		expect( requestOAuthToken() ).toBe( true );
		const authorize = new URL( vi.mocked( browserLocation.replace ).mock.calls[ 0 ][ 0 ] );
		expect( authorize.searchParams.get( 'redirect_uri' ) ).toBe(
			'https://example.com/oauth/token?next=%2Fme%2Fsecurity%2Fsocial-logins'
		);
	} );

	test( 'sends an OAuth dashboard to get a token', () => {
		config.enable( 'oauth' );

		expect( requestOAuthToken() ).toBe( true );

		const authorizeUrl = new URL( vi.mocked( browserLocation.replace ).mock.calls[ 0 ][ 0 ] );
		expect( authorizeUrl.origin + authorizeUrl.pathname ).toBe(
			'https://public-api.wordpress.com/oauth2/authorize'
		);
		expect( authorizeUrl.searchParams.get( 'redirect_uri' ) ).toBe(
			'https://example.com/oauth/token?next=%2Foverview%3Ftab%3Dsites'
		);
		expect( authorizeUrl.searchParams.get( 'state' ) ).toBe(
			window.sessionStorage.getItem( 'wpcom_oauth_state' )
		);
		expect( mockedBumpStat ).toHaveBeenCalledWith( 'dashboard-auth', 'bounce:no-token' );
		expect( window.sessionStorage.getItem( 'wpcom_oauth_support_session' ) ).toBeNull();
	} );

	test( 'records the trip as a bounce', () => {
		config.enable( 'oauth' );

		requestOAuthToken();

		const record = JSON.parse( window.sessionStorage.getItem( 'wpcom_auth_bounce_count' ) ?? '' );
		expect( record.count ).toBe( 1 );
		expect( mockedBumpStat ).not.toHaveBeenCalledWith( 'dashboard-auth-loop', expect.anything() );
	} );

	test( 'records that the flow started inside a support session', () => {
		config.enable( 'oauth' );
		window.isSupportSession = true;

		expect( requestOAuthToken() ).toBe( true );
		expect( window.sessionStorage.getItem( 'wpcom_oauth_support_session' ) ).toBe( '1' );
	} );

	test( 'does not redirect again when the last trip through OAuth came back without a token', () => {
		config.enable( 'oauth' );
		window.sessionStorage.setItem(
			'wpcom_auth_bounce_count',
			JSON.stringify( { count: 1, at: Date.now() } )
		);

		expect( requestOAuthToken() ).toBe( false );
		expect( browserLocation.replace ).not.toHaveBeenCalled();
		expect( mockedBumpStat ).not.toHaveBeenCalledWith( 'dashboard-auth', 'bounce:no-token' );
	} );

	test( 'does not count a skipped redirect as a bounce', () => {
		config.enable( 'oauth' );
		const record = { count: 1, at: Date.now() };
		window.sessionStorage.setItem( 'wpcom_auth_bounce_count', JSON.stringify( record ) );

		requestOAuthToken();

		expect( window.sessionStorage.getItem( 'wpcom_auth_bounce_count' ) ).toBe(
			JSON.stringify( record )
		);
		expect( mockedBumpStat ).not.toHaveBeenCalledWith( 'dashboard-auth-loop', expect.anything() );
	} );

	test( 'does nothing on a dashboard that does not use OAuth', () => {
		expect( requestOAuthToken() ).toBe( false );
		expect( browserLocation.replace ).not.toHaveBeenCalled();
	} );
} );

describe( 'getOAuthToken', () => {
	afterEach( () => {
		config.disable( 'oauth' );
		store.remove( 'wpcom_token' );
		delete window.isSupportSession;
	} );

	test( 'returns the saved token', () => {
		config.enable( 'oauth' );
		store.set( 'wpcom_token', 'token' );

		expect( getOAuthToken() ).toBe( 'token' );
	} );

	test( 'returns nothing on a dashboard that does not use OAuth', () => {
		store.set( 'wpcom_token', 'token' );

		expect( getOAuthToken() ).toBeUndefined();
	} );

	test( 'uses the token a support session saved for the tab', () => {
		config.enable( 'oauth' );
		window.isSupportSession = true;
		window.sessionStorage.setItem( 'wpcom_token', 'customer-token' );

		expect( getOAuthToken() ).toBe( 'customer-token' );
	} );

	test( 'ignores a tab token once the support session is over', () => {
		config.enable( 'oauth' );
		window.sessionStorage.setItem( 'wpcom_token', 'customer-token' );

		expect( getOAuthToken() ).toBeUndefined();
	} );
} );

describe( '<AuthProvider> user fetch errors', () => {
	type MeResponseBuilder = ( me: nock.Interceptor ) => nock.Scope;

	function mockMeEndpoint( respond: MeResponseBuilder ) {
		return respond(
			nock( 'https://public-api.wordpress.com' ).get( '/rest/v1.1/me' ).query( true )
		);
	}

	type BumpStatReason = 'error' | 'unauthorized';
	type ErrorCase = [ string, MeResponseBuilder, BumpStatReason ];

	const TRANSIENT_ERRORS: ErrorCase[] = [
		[
			'a server error',
			( me ) => me.reply( 500, { error: 'internal_server_error', message: 'Something broke' } ),
			'error',
		],
		[
			'an unavailable service',
			( me ) => me.reply( 503, { error: 'service_unavailable', message: 'Try again later' } ),
			'error',
		],
		[ 'a network failure', ( me ) => me.replyWithError( 'offline' ), 'error' ],
	];

	const UNAUTHORIZED_ERRORS: ErrorCase[] = [
		[
			'a 401',
			( me ) =>
				me.reply( 401, { error: 'invalid_token', message: 'The OAuth2 token is invalid.' } ),
			'unauthorized',
		],
		[
			'a 403 authorization_required',
			( me ) =>
				me.reply( 403, { error: 'authorization_required', message: 'User cannot access this' } ),
			'unauthorized',
		],
	];

	beforeEach( () => {
		window.history.replaceState( null, '', '/sites' );
	} );

	afterEach( () => {
		config.disable( 'wpcom-user-bootstrap' );
		delete window.currentUser;
		focusManager.setFocused( undefined );
	} );

	describe( 'on first load', () => {
		test.each( [ ...TRANSIENT_ERRORS, ...UNAUTHORIZED_ERRORS ] )(
			'redirects to login after %s',
			async ( _name, respond, reason ) => {
				mockMeEndpoint( respond );

				renderAuth();

				await waitFor( () =>
					expect( mockedBumpStat ).toHaveBeenCalledWith( 'dashboard-auth', `bounce:${ reason }` )
				);
				expect( browserLocation.assign ).toHaveBeenCalledWith(
					expect.stringContaining( '/log-in?redirect_to=' )
				);
				expect( screen.queryByText( 'signed in' ) ).not.toBeInTheDocument();
			}
		);
	} );

	describe.each( [
		[
			'loaded from window.currentUser',
			() => {
				config.enable( 'wpcom-user-bootstrap' );
				window.currentUser = testUser;
			},
		],
		[ 'fetched from /me', () => mockMeEndpoint( ( me ) => me.reply( 200, testUser ) ) ],
	] )( 'when refetching a user %s', ( _source, signIn ) => {
		test.each( TRANSIENT_ERRORS )( 'keeps the app on screen after %s', async ( _name, respond ) => {
			signIn();
			const { queryClient } = renderAuth();
			expect( await screen.findByText( 'signed in' ) ).toBeVisible();

			mockMeEndpoint( respond );

			await queryClient.refetchQueries( { queryKey: AUTH_QUERY_KEY } );

			await waitFor( () =>
				expect( queryClient.getQueryState( AUTH_QUERY_KEY )?.status ).toBe( 'error' )
			);
			expect( screen.getByText( 'signed in' ) ).toBeVisible();
			expect( browserLocation.assign ).not.toHaveBeenCalled();
			expect( mockedBumpStat ).not.toHaveBeenCalledWith(
				'dashboard-auth',
				expect.stringMatching( /^bounce:/ )
			);
		} );

		test.each( TRANSIENT_ERRORS )(
			'refetches the user on the next window focus after %s',
			async ( _name, respond ) => {
				function Username() {
					return <div>username: { useAuth().user.username }</div>;
				}

				signIn();
				const { queryClient } = renderAuth( { children: <Username /> } );
				expect( await screen.findByText( 'username: testuser' ) ).toBeVisible();

				mockMeEndpoint( respond );
				act( () => updateCurrentUser( queryClient, { username: 'patched' } ) );

				await waitFor( () =>
					expect( queryClient.getQueryState( AUTH_QUERY_KEY )?.status ).toBe( 'error' )
				);
				expect( screen.getByText( 'username: patched' ) ).toBeVisible();

				mockMeEndpoint( ( me ) => me.reply( 200, { ...testUser, username: 'confirmed' } ) );
				act( () => focusManager.setFocused( true ) );

				expect( await screen.findByText( 'username: confirmed' ) ).toBeVisible();
				expect( browserLocation.assign ).not.toHaveBeenCalled();
			}
		);

		test.each( UNAUTHORIZED_ERRORS )( 'redirects to login after %s', async ( _name, respond ) => {
			signIn();
			const { queryClient } = renderAuth();
			expect( await screen.findByText( 'signed in' ) ).toBeVisible();

			mockMeEndpoint( respond );

			await queryClient.refetchQueries( { queryKey: AUTH_QUERY_KEY } );

			await waitFor( () =>
				expect( mockedBumpStat ).toHaveBeenCalledWith( 'dashboard-auth', 'bounce:unauthorized' )
			);
			expect( browserLocation.assign ).toHaveBeenCalledWith(
				expect.stringContaining( '/log-in?redirect_to=' )
			);
			expect( screen.queryByText( 'signed in' ) ).not.toBeInTheDocument();
		} );
	} );
} );

describe( 'useSessionStateQuery', () => {
	function renderSessionState( queryClient = new QueryClient() ) {
		return renderHook( () => useSessionStateQuery(), {
			wrapper: ( { children } ) => (
				<QueryClientProvider client={ queryClient }>{ children }</QueryClientProvider>
			),
		} );
	}

	test( 'reports a session that can no longer authenticate as dead', async () => {
		nock( 'https://public-api.wordpress.com' )
			.get( '/rest/v1.1/me' )
			.query( true )
			.reply( 403, { error: 'authorization_required', message: 'User cannot access this' } );

		const { result } = renderSessionState();

		await waitFor( () => expect( result.current.data ).toBe( 'dead' ) );
	} );

	test( 'reports an account that merely lacks a permission as alive', async () => {
		nock( 'https://public-api.wordpress.com' )
			.get( '/rest/v1.1/me' )
			.query( true )
			.reply( 200, testUser );

		const { result } = renderSessionState();

		await waitFor( () => expect( result.current.data ).toBe( 'alive' ) );
	} );

	test( 'separates a probe that never answered from a dead session', async () => {
		nock( 'https://public-api.wordpress.com' )
			.get( '/rest/v1.1/me' )
			.query( true )
			.replyWithError( 'offline' );

		const { result } = renderSessionState();

		await waitFor( () => expect( result.current.data ).toBe( 'unknown' ) );
	} );

	test( 'reuses an answer already in the cache', async () => {
		nock( 'https://public-api.wordpress.com' )
			.get( '/rest/v1.1/me' )
			.query( true )
			.reply( 200, testUser );
		// A refetch would consume this and flip the answer, so an extra request shows
		// up rather than passing unnoticed.
		nock( 'https://public-api.wordpress.com' )
			.get( '/rest/v1.1/me' )
			.query( true )
			.reply( 403, { error: 'authorization_required', message: 'User cannot access this' } );

		const queryClient = new QueryClient();
		await queryClient.fetchQuery( sessionStateQuery() );

		const { result } = renderSessionState( queryClient );

		await waitFor( () => expect( result.current.data ).toBe( 'alive' ) );
		await expect(
			waitFor( () => expect( nock.isDone() ).toBe( true ), { timeout: 250 } )
		).rejects.toThrow();
		expect( result.current.data ).toBe( 'alive' );
	} );
} );

describe( 'logout', () => {
	const user = {
		...testUser,
		logout_URL: 'https://wordpress.com/wp-login.php?action=logout&_wpnonce=abc123',
	};

	test( 'ends the WordPress.com session through the logout endpoint', async () => {
		let body: unknown;
		const scope = nock( 'https://wordpress.com' )
			.post( '/wp-login.php' )
			.query( { action: 'logout-endpoint' } )
			.reply( 200, async ( request: Request ) => {
				body = Object.fromEntries( new URLSearchParams( await request.text() ) );
				return { success: true, data: { redirect_to: 'https://wordpress.com/?apppromo' } };
			} );

		await logout( user );

		expect( scope.isDone() ).toBe( true );
		expect( body ).toMatchObject( { logout_nonce: 'abc123' } );
		expect( browserLocation.assign ).toHaveBeenCalledWith( 'https://wordpress.com/?apppromo' );
	} );

	test( 'still leaves when the local cleanup fails', async () => {
		nock( 'https://wordpress.com' )
			.post( '/wp-login.php' )
			.query( { action: 'logout-endpoint' } )
			.reply( 200, { success: true, data: { redirect_to: 'https://wordpress.com/?apppromo' } } );
		const removeItem = vi.spyOn( Storage.prototype, 'removeItem' ).mockImplementation( () => {
			throw new Error( 'storage is unavailable' );
		} );

		try {
			await logout( user );
		} finally {
			removeItem.mockRestore();
		}

		expect( browserLocation.assign ).toHaveBeenCalledWith( 'https://wordpress.com/?apppromo' );
	} );

	test( 'keeps the session when the user stays to keep unsaved changes', async () => {
		const scope = nock( 'https://wordpress.com' )
			.post( '/wp-login.php' )
			.query( { action: 'logout-endpoint' } )
			.reply( 200, { success: true, data: { redirect_to: 'https://wordpress.com/?apppromo' } } );
		render( <NavigationBlocker shouldBlock message="Discard your changes?" /> );
		const confirm = vi.spyOn( window, 'confirm' ).mockReturnValue( false );

		await logout( user );

		expect( confirm ).toHaveBeenCalledWith( 'Discard your changes?' );
		expect( scope.isDone() ).toBe( false );
		expect( browserLocation.assign ).not.toHaveBeenCalled();
	} );

	test( 'ends the session once the user agrees to discard unsaved changes', async () => {
		const scope = nock( 'https://wordpress.com' )
			.post( '/wp-login.php' )
			.query( { action: 'logout-endpoint' } )
			.reply( 200, { success: true, data: { redirect_to: 'https://wordpress.com/?apppromo' } } );
		render( <NavigationBlocker shouldBlock /> );
		vi.spyOn( window, 'confirm' ).mockReturnValue( true );

		await logout( user );

		expect( scope.isDone() ).toBe( true );
		expect( navigationStore.getSnapshot().shouldBlock ).toBe( false );
		expect( browserLocation.assign ).toHaveBeenCalledWith( 'https://wordpress.com/?apppromo' );
	} );

	test( 'falls back to logout_URL when the logout endpoint fails', async () => {
		const scope = nock( 'https://wordpress.com' )
			.post( '/wp-login.php' )
			.query( { action: 'logout-endpoint' } )
			.reply( 403, 'Invalid nonce' );

		await logout( user );

		expect( scope.isDone() ).toBe( true );
		expect( browserLocation.assign ).toHaveBeenCalledWith( user.logout_URL );
	} );
} );

describe( 'redirectAfterSessionEnd', () => {
	afterEach( () => {
		vi.useRealTimers();
	} );

	test( 'still clears the classic user store when an earlier step fails', async () => {
		store.set( 'wpcom_user_id', 1 );
		const removeItem = vi.spyOn( Storage.prototype, 'removeItem' ).mockImplementation( () => {
			throw new Error( 'storage is unavailable' );
		} );

		try {
			await redirectAfterSessionEnd( 'https://wordpress.com/me/account/closed' );
		} finally {
			removeItem.mockRestore();
		}

		expect( store.get( 'wpcom_user_id' ) ).toBeUndefined();
		expect( browserLocation.assign ).toHaveBeenCalledWith(
			'https://wordpress.com/me/account/closed'
		);
		expect( captureException ).toHaveBeenCalledWith( new Error( 'storage is unavailable' ) );
	} );

	test( 'leaves after a few seconds when the cleanup stalls', async () => {
		vi.useFakeTimers();
		const { clearStore } = await import( 'calypso/lib/user/store' );
		vi.mocked( clearStore ).mockReturnValueOnce( new Promise( () => {} ) );

		const done = redirectAfterSessionEnd( 'https://wordpress.com/me/account/closed' );
		await vi.advanceTimersByTimeAsync( 2900 );
		expect( browserLocation.assign ).not.toHaveBeenCalled();

		await vi.advanceTimersByTimeAsync( 100 );
		await done;
		expect( browserLocation.assign ).toHaveBeenCalledWith(
			'https://wordpress.com/me/account/closed'
		);
	} );

	test( 'leaves the way the caller asks', async () => {
		const leave = vi.fn();

		await redirectAfterSessionEnd( 'https://wordpress.com/me/account/closed', leave );

		expect( leave ).toHaveBeenCalledWith( 'https://wordpress.com/me/account/closed' );
		expect( browserLocation.assign ).not.toHaveBeenCalled();
	} );
} );
