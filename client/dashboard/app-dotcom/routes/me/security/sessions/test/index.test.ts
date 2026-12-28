/**
 * @vitest-environment jsdom
 */

import { userSettingsQuery } from '@automattic/api-queries';
import config from '@automattic/calypso-config';
import { browserLocation } from '@automattic/calypso-url';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import nock from 'nock';
import { vi } from 'vitest';
import {
	mockTeams,
	mockUserSettings,
	queryClient,
	renderRoute,
} from '../../../../../../test-utils/render-route';
import '..';

describe( '<SecuritySessionsScreen>', () => {
	afterEach( () => {
		config.disable( 'me/sessions' );
		vi.useRealTimers();
		vi.restoreAllMocks();
	} );

	const session = {
		session_id: 'current',
		is_current: true,
		active: true,
		expires_at: '2099-01-01T00:00:00Z',
		device: { platform: 'Windows' },
	};

	test( 'shows only active sessions with browser major versions and fallbacks', async () => {
		config.enable( 'me/sessions' );
		mockUserSettings( { two_step_enabled: true } );
		mockTeams( [ { slug: 'a8c' } ] );
		nock( 'https://public-api.wordpress.com' )
			.get( '/wpcom/v2/me/sessions' )
			.query( true )
			.reply( 200, [
				{
					...session,
					device: { platform: 'Macintosh', browser: 'Chrome', version: '145.0.12' },
					region: 'California',
					login_at: '2025-01-01T00:00:00Z',
				},
				{ ...session, session_id: 'unknown', is_current: null, device: {} },
				{ ...session, session_id: 'expired', expires_at: '2000-01-01T00:00:00Z' },
				{ ...session, session_id: 'inactive', active: false },
			] );

		renderRoute( '/me/security/sessions' );
		expect( await screen.findByText( 'macOS' ) ).toBeVisible();
		expect( screen.getByText( 'Chrome 145 · Current session' ) ).toBeVisible();
		expect( screen.getByText( 'Unknown device' ) ).toBeVisible();
		expect( screen.getByText( 'Location unavailable' ) ).toBeVisible();
		expect( screen.getByText( 'Sign-in time unavailable' ) ).toBeVisible();
		expect( screen.getAllByRole( 'button', { name: 'Log out' } ) ).toHaveLength( 2 );
	} );

	const app = {
		type: 'mobile_app',
		app: 'WordPress / Jetpack',
		authorized_at: '2025-02-15T12:00:00Z',
		session_id: null,
		is_current: null,
		can_revoke: false,
		active: null,
		expires_at: null,
		login_at: null,
		device: { platform: 'Android', browser: null, version: null },
	};

	test( 'shows authorizations without offering logout and revokes only the selected service', async () => {
		const user = userEvent.setup();
		config.enable( 'me/sessions' );
		mockUserSettings( { two_step_enabled: true } );
		mockTeams( [ { slug: 'a8c' } ] );
		const service = {
			...session,
			type: 'service',
			session_id: 'service',
			is_current: false,
			can_revoke: true,
			device: { browser: 'WordPress.com service (XML-RPC)' },
		};
		const readOnly = { ...session, type: 'web', can_revoke: false };
		const api = nock( 'https://public-api.wordpress.com' );
		api
			.get( '/wpcom/v2/me/sessions' )
			.query( true )
			.reply( 200, [
				app,
				service,
				readOnly,
				{ ...app, app: 'Expired app', expires_at: '2020-01-01T00:00:00Z' },
			] );
		api.delete( '/wpcom/v2/me/sessions/service' ).query( true ).reply( 204 );
		api.get( '/wpcom/v2/me/sessions' ).query( true ).reply( 200, [ app, readOnly ] );
		renderRoute( '/me/security/sessions' );
		expect( await screen.findByText( 'WordPress / Jetpack' ) ).toBeVisible();
		expect( screen.getByText( /Authorized app.*Android/ ) ).toBeVisible();
		expect( screen.getByText( /Authorized .*2025/ ) ).toBeVisible();
		expect( screen.queryByText( 'Expired app' ) ).not.toBeInTheDocument();
		expect( screen.getByText( 'Windows' ) ).toBeVisible();
		await user.click( screen.getByRole( 'button', { name: 'Log out' } ) );
		const dialog = await screen.findByRole( 'dialog' );
		expect( dialog ).toHaveTextContent( 'WordPress.com service (XML-RPC)' );
		expect( dialog ).toHaveTextContent( /mobile app access/ );
		await user.click( within( dialog ).getByRole( 'button', { name: 'Log out' } ) );
		await waitFor( () => expect( api.isDone() ).toBe( true ) );
		await waitFor( () =>
			expect( screen.queryByText( 'WordPress.com service (XML-RPC)' ) ).not.toBeInTheDocument()
		);
		expect( screen.getByText( 'WordPress / Jetpack' ) ).toBeVisible();
	} );

	test( 'removes an expiring session and closes its confirmation while refreshing the list', async () => {
		vi.useFakeTimers( { shouldAdvanceTime: true } );
		const user = userEvent.setup( { advanceTimers: vi.advanceTimersByTime } );
		config.enable( 'me/sessions' );
		mockUserSettings( { two_step_enabled: true } );
		mockTeams( [ { slug: 'a8c' } ] );
		const expiring = { ...session, expires_at: new Date( Date.now() + 60_000 ).toISOString() };
		const other = {
			...session,
			session_id: 'other',
			is_current: false,
			device: { platform: 'Linux' },
		};
		const api = nock( 'https://public-api.wordpress.com' );
		api.get( '/wpcom/v2/me/sessions' ).query( true ).reply( 200, [ expiring, other, app ] );
		api.get( '/wpcom/v2/me/sessions' ).query( true ).reply( 200, [ other, app ] );
		renderRoute( '/me/security/sessions' );
		const buttons = await screen.findAllByRole( 'button', { name: 'Log out' } );
		await user.click( buttons[ 0 ] );
		expect( await screen.findByRole( 'dialog' ) ).toHaveTextContent( 'Windows' );

		await act( () => vi.advanceTimersByTimeAsync( 60_000 ) );
		await waitFor( () => expect( api.isDone() ).toBe( true ) );
		expect( screen.queryByRole( 'dialog' ) ).not.toBeInTheDocument();
		expect( screen.queryByText( 'Windows' ) ).not.toBeInTheDocument();
		expect( screen.getByText( 'Linux' ) ).toBeVisible();
		expect( screen.getByText( 'WordPress / Jetpack' ) ).toBeVisible();
	} );

	test( 'pages through 21 sessions using the URL and response totals', async () => {
		const user = userEvent.setup();
		config.enable( 'me/sessions' );
		mockUserSettings( { two_step_enabled: true } );
		mockTeams( [ { slug: 'a8c' } ] );
		const sessions = Array.from( { length: 20 }, ( _, index ) => ( {
			...session,
			session_id: String( index ),
			is_current: false,
			device: { platform: 'Device ' + ( index + 1 ) },
		} ) );
		const items = [
			...sessions,
			{ ...app, app: 'WooCommerce', device: { platform: 'iOS' }, expires_at: session.expires_at },
		];
		for ( const page of [ 1, 2 ] ) {
			nock( 'https://public-api.wordpress.com' )
				.get( '/wpcom/v2/me/sessions' )
				.query( ( query ) => query.page === String( page ) && query.per_page === '20' )
				.reply( 200, items.slice( ( page - 1 ) * 20, page * 20 ), {
					'X-WP-Total': '21',
					'X-WP-TotalPages': '2',
				} );
		}
		const { router } = renderRoute( '/me/security/sessions' );
		expect( await screen.findByText( 'Device 20' ) ).toBeVisible();
		await user.click( screen.getByRole( 'button', { name: 'Next page' } ) );
		expect( await screen.findByText( 'WooCommerce' ) ).toBeVisible();
		expect( screen.getByText( /Authorized app.*iOS/ ) ).toBeVisible();
		expect( screen.queryByRole( 'button', { name: 'Log out' } ) ).not.toBeInTheDocument();
		expect( router.history.location.search ).toBe( '?page=2' );
		expect( screen.queryByText( 'Device 20' ) ).not.toBeInTheDocument();
		expect( screen.getByRole( 'button', { name: 'Next page' } ) ).toHaveAttribute(
			'aria-disabled',
			'true'
		);
		await user.click( screen.getByRole( 'button', { name: 'Previous page' } ) );
		expect( await screen.findByText( 'Device 1' ) ).toBeVisible();
		expect( router.history.location.search ).toBe( '' );
	} );

	test( 'hides sessions when two-step is disabled and checks access again when enabled', async () => {
		config.enable( 'me/sessions' );
		let enabled = true;
		nock( 'https://public-api.wordpress.com' )
			.persist()
			.get( '/rest/v1.1/me/settings' )
			.query( true )
			.reply( 200, () => ( { two_step_enabled: enabled } ) );
		mockTeams( [ { slug: 'a8c' } ] );
		nock( 'https://public-api.wordpress.com' )
			.get( '/wpcom/v2/me/sessions' )
			.query( true )
			.reply( 200, [ session ] );
		renderRoute( '/me/security/sessions' );
		expect( await screen.findByText( 'Windows' ) ).toBeVisible();
		enabled = false;
		await act( () => queryClient.refetchQueries( userSettingsQuery() ) );
		expect(
			await screen.findByRole( 'link', { name: 'Set up two-step authentication' } )
		).toBeVisible();
		expect( screen.queryByText( 'Windows' ) ).not.toBeInTheDocument();
		nock( 'https://public-api.wordpress.com' )
			.get( '/wpcom/v2/me/sessions' )
			.query( true )
			.reply( 200, [ { ...session, device: { platform: 'Linux' } } ] );
		enabled = true;
		await act( () => queryClient.refetchQueries( userSettingsQuery() ) );
		expect( await screen.findByText( 'Linux' ) ).toBeVisible();
	} );

	async function openLogout( isCurrent: boolean | null ) {
		config.enable( 'me/sessions' );
		mockUserSettings( { two_step_enabled: true } );
		mockTeams( [ { slug: 'a8c' } ] );
		const assign = vi.spyOn( browserLocation, 'assign' ).mockImplementation( () => {} );
		const api = nock( 'https://public-api.wordpress.com' );
		api
			.get( '/wpcom/v2/me/sessions' )
			.query( true )
			.reply( 200, [ { ...session, is_current: isCurrent } ] );
		const user = userEvent.setup();
		const { unmount } = renderRoute( '/me/security/sessions' );
		await user.click( await screen.findByRole( 'button', { name: 'Log out' } ) );
		const dialog = await screen.findByRole( 'dialog' );
		const confirm = () => user.click( within( dialog ).getByRole( 'button', { name: 'Log out' } ) );
		const logout = api.delete( '/wpcom/v2/me/sessions/current' ).query( true );
		return { api, assign, confirm, dialog, logout, unmount };
	}

	test.each( [ false, true ] )(
		'clears account data and redirects after current logout (unmounted: %s)',
		async ( leave ) => {
			const { api, assign, confirm, dialog, logout, unmount } = await openLogout( true );
			expect( dialog ).toHaveTextContent( 'logged out of this browser' );
			const response = Promise.withResolvers< [ number, string ] >();
			logout.reply( () => response.promise );
			const refresh = nock( 'https://public-api.wordpress.com' )
				.get( '/wpcom/v2/me/sessions' )
				.query( true )
				.reply( 200, [] );
			localStorage.setItem( 'REACT_QUERY_OFFLINE_CACHE', 'cached' );
			await confirm();
			await waitFor( () => expect( api.isDone() ).toBe( true ) );
			if ( leave ) {
				unmount();
			}
			response.resolve( [ 204, '' ] );
			await waitFor( () =>
				expect( assign ).toHaveBeenCalledWith( expect.stringContaining( '/log-in' ) )
			);
			expect( localStorage.getItem( 'REACT_QUERY_OFFLINE_CACHE' ) ).toBeNull();
			expect( refresh.isDone() ).toBe( false );
		}
	);

	test( 'warns and refreshes without redirecting when the current session is unknown', async () => {
		const { api, assign, confirm, dialog, logout } = await openLogout( null );
		expect( dialog ).toHaveTextContent( 'If this is your current session' );
		logout.reply( 204 );
		api.get( '/wpcom/v2/me/sessions' ).query( true ).reply( 200, [] );
		await confirm();
		expect(
			await screen.findByText( 'No active sessions or authorized apps found.' )
		).toBeVisible();
		expect( assign ).not.toHaveBeenCalled();
	} );

	test( 'sends the user to reauthorize when verification expires before logout', async () => {
		const { assign, confirm, logout } = await openLogout( false );
		logout.reply( 401, { code: 'reauthorization_required', message: 'Verification expired' } );
		await confirm();
		await waitFor( () =>
			expect( assign ).toHaveBeenCalledWith( expect.stringContaining( '/me/reauth-required' ) )
		);
		expect( screen.queryByText( 'Windows' ) ).not.toBeInTheDocument();
	} );

	test( 'does not restore a revoked session when the list fails to refresh', async () => {
		const { api, confirm, logout } = await openLogout( false );
		logout.reply( 204 );
		api
			.get( '/wpcom/v2/me/sessions' )
			.query( true )
			.reply( 503, { code: 'unavailable', message: 'Session list unavailable.' } );
		await confirm();
		expect( await screen.findByText( 'Session list unavailable.' ) ).toBeVisible();
		expect( screen.queryByText( 'Windows' ) ).not.toBeInTheDocument();
	} );

	test( 'recovers from a two-step setup error after settings refresh', async () => {
		const { api, confirm, logout } = await openLogout( false );
		logout.reply( 204 );
		api
			.get( '/wpcom/v2/me/sessions' )
			.query( true )
			.reply( 403, { code: 'two_step_required', message: 'Enable two-step authentication.' } );
		await confirm();
		expect(
			await screen.findByRole( 'link', { name: 'Set up two-step authentication' } )
		).toBeVisible();
		expect( screen.queryByText( 'Windows' ) ).not.toBeInTheDocument();

		api
			.get( '/wpcom/v2/me/sessions' )
			.query( true )
			.reply( 200, [ { ...session, session_id: 'new', device: { platform: 'Linux' } } ] );
		await act( () => queryClient.refetchQueries( userSettingsQuery() ) );
		expect( await screen.findByText( 'Linux' ) ).toBeVisible();
	} );

	async function confirmSessionLogout( status: number ) {
		const user = userEvent.setup();
		config.enable( 'me/sessions' );
		mockUserSettings( { two_step_enabled: true } );
		mockTeams( [ { slug: 'a8c' } ] );
		const other = {
			...session,
			session_id: 'other',
			is_current: false,
			device: { platform: 'Linux' },
		};
		const api = nock( 'https://public-api.wordpress.com' );
		api.get( '/wpcom/v2/me/sessions' ).query( true ).reply( 200, [ session, other ] );
		const logout = nock( 'https://public-api.wordpress.com' )
			.delete( '/wpcom/v2/me/sessions/other' )
			.query( true )
			.reply( status, status === 204 ? undefined : { code: 'error', message: 'Request failed.' } );
		if ( status !== 500 ) {
			api.get( '/wpcom/v2/me/sessions' ).query( true ).reply( 200, [ session ] );
		}

		renderRoute( '/me/security/sessions' );
		const buttons = await screen.findAllByRole( 'button', { name: 'Log out' } );
		await user.click( buttons[ 1 ] );
		const dialog = await screen.findByRole( 'dialog' );
		expect( dialog ).toHaveTextContent( 'Linux' );
		await user.click( within( dialog ).getByText( 'Cancel' ) );
		expect( logout.isDone() ).toBe( false );

		await user.click( buttons[ 1 ] );
		await user.click(
			within( await screen.findByRole( 'dialog' ) ).getByRole( 'button', { name: 'Log out' } )
		);
		await waitFor( () => expect( logout.isDone() ).toBe( true ) );
		await waitFor( () => expect( screen.queryByRole( 'dialog' ) ).not.toBeInTheDocument() );
		return user;
	}

	test.each( [
		{ status: 204, outcome: 'logs out only the selected browser after confirmation' },
		{ status: 404, outcome: 'refreshes the list when the selected session has already ended' },
	] )( '$outcome', async ( { status } ) => {
		await confirmSessionLogout( status );
		await waitFor( () => expect( screen.queryByText( 'Linux' ) ).not.toBeInTheDocument() );
		expect( screen.getByText( 'Windows' ) ).toBeVisible();
	} );

	test( 'keeps the selected session available for retry if logout fails', async () => {
		const user = await confirmSessionLogout( 500 );
		expect( screen.getByText( 'Linux' ) ).toBeVisible();
		await user.click( screen.getAllByRole( 'button', { name: 'Log out' } )[ 1 ] );
		expect( await screen.findByRole( 'dialog' ) ).toHaveTextContent( 'Linux' );
	} );
} );
