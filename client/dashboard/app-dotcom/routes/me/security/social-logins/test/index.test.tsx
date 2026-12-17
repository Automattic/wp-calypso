/**
 * @vitest-environment jsdom
 */
import { isEnabled } from '@automattic/calypso-config';
import { browserLocation } from '@automattic/calypso-url';
import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { dispatch } from '@wordpress/data';
import { store as noticesStore } from '@wordpress/notices';
import nock from 'nock';
import { vi } from 'vitest';
import dashboard from '../../../../../../../../config/dashboard-production.json';
import login from '../../../../../../../../config/production.json';
import { captureChatGPTSettingsCallback } from '../../../../../../account/social-logins/callback';
import Snackbars from '../../../../../../app/snackbars';
import { defaultUser, render } from '../../../../../../test-utils';
import SecuritySocialLoginsScreen from '../index';
import type { User } from '@automattic/api-core';

vi.mock( '@automattic/calypso-config', () => {
	const isEnabled = vi.fn();
	const config = ( key: string ) => ( key === 'wpcom_url' ? 'https://wordpress.com' : key );
	return { default: Object.assign( config, { isEnabled } ), isEnabled };
} );
vi.mock( '@automattic/load-script', () => ( { loadScript: vi.fn( () => Promise.resolve() ) } ) );

const API = 'https://public-api.wordpress.com';
const PAGE = '/me/security/social-logins';
const GRANT_FAILURE = { error: 'claude_grant_invalid', message: 'GRANT-MESSAGE' };

const enableFlags = ( ...flags: string[] ) =>
	vi.mocked( isEnabled ).mockImplementation( ( flag ) => flags.includes( flag ) );

function renderPage( { query = '', connections = [] as object[] } = {} ) {
	window.history.pushState( {}, '', PAGE + query );
	captureChatGPTSettingsCallback();
	return render(
		<>
			<SecuritySocialLoginsScreen />
			<Snackbars />
		</>,
		{ user: { ...defaultUser, social_login_connections: connections } as User }
	);
}

function mockExchange() {
	const bodies: object[] = [];
	nock( 'https://wordpress.com' )
		.post( '/wp-login.php' )
		.query( { action: 'exchange-social-auth-code' } )
		.times( 3 )
		.reply( 200, async ( request: Request ) => {
			bodies.push( Object.fromEntries( new URLSearchParams( await request.text() ) ) );
			return { success: true, data: { access_token: 'GRANT', wpcom_user_id: null } };
		} );
	return bodies;
}

function mockSocialLogin( action: 'connect' | 'disconnect', status = 200, response: object = {} ) {
	const bodies: object[] = [];
	nock( API )
		.post( `/rest/v1.1/me/social-login/${ action }` )
		.times( 2 )
		.reply( status, async ( request: Request ) => {
			bodies.push( await request.json() );
			return response;
		} );
	return bodies;
}

// The row titles have no role of their own.
const rowTitles = () =>
	screen
		.getAllByText( /^(Google|Apple|Claude|ChatGPT|GitHub|PayPal)$/ )
		.map( ( title ) => title.textContent );

// A snackbar is a dismiss button. Its text also lands in the a11y live region.
const findSnackbarTexts = async () =>
	( await screen.findAllByRole( 'button', { name: 'Dismiss this notice' } ) ).map(
		( snackbar ) => snackbar.textContent
	);

const settle = () => new Promise( ( resolve ) => setTimeout( resolve, 50 ) );

describe( '<SecuritySocialLoginsScreen>', () => {
	afterEach( () => {
		act( () => {
			dispatch( noticesStore ).removeAllNotices( 'snackbar' );
		} );
		window.history.pushState( {}, '', '/' );
		vi.mocked( isEnabled ).mockReset();
		vi.restoreAllMocks();
	} );

	test( 'ignores ChatGPT callbacks when the flag is off', async () => {
		const exchanges = mockExchange();
		renderPage( { query: '?service=chatgpt&code=HC&state=SS' } );
		expect( screen.queryByText( 'ChatGPT' ) ).not.toBeInTheDocument();
		await settle();
		expect( exchanges ).toEqual( [] );
	} );

	test.each( [
		[ 'hides', [ 'sign-in-with-chatgpt' ], '' ],
		[ 'hides', [ 'sign-in-with-chatgpt' ], '?signin_chatgpt=0' ],
		[ 'hides', [], '?signin_chatgpt=1' ],
		[ 'shows', [ 'sign-in-with-chatgpt' ], '?signin_chatgpt=1' ],
	] )( '%s the ChatGPT row with the flags %o and the query "%s"', ( name, flags, query ) => {
		enableFlags( ...flags );
		renderPage( { query } );
		expect( rowTitles().includes( 'ChatGPT' ) ).toBe( name === 'shows' );
	} );

	test( 'keeps the ChatGPT row after Connect clears the query', async () => {
		enableFlags( 'sign-in-with-chatgpt' );
		renderPage( { query: '?signin_chatgpt=1' } );
		vi.spyOn( browserLocation, 'assign' ).mockImplementation( () => {} );
		act( () => window.history.replaceState( {}, '', PAGE ) );
		await userEvent.click( screen.getAllByRole( 'button', { name: 'Connect' } )[ 2 ] );
		expect( rowTitles() ).toContain( 'ChatGPT' );
	} );

	test( 'starts a new ChatGPT connection with the clean settings URL', async () => {
		enableFlags( 'sign-in-with-chatgpt' );
		renderPage( { query: '?signin_chatgpt=1&unrelated=1' } );
		const redirectUri = window.location.origin + PAGE;
		const assign = vi.spyOn( browserLocation, 'assign' ).mockImplementation( () => {} );
		await userEvent.click( screen.getAllByRole( 'button', { name: 'Connect' } )[ 2 ] );
		expect( assign ).toHaveBeenCalledExactlyOnceWith(
			`${ API }/wpcom/v2/social-oidc/chatgpt/app-authorize?redirect_uri=${ encodeURIComponent( redirectUri ) }&ux_mode=redirect`
		);
	} );

	test.each( [ '?service=chatgpt&code=HC', '?service=chatgpt&code=HC&state=SS&error=cancelled' ] )(
		'rejects an incomplete or cancelled return %s',
		async ( query ) => {
			enableFlags( 'sign-in-with-chatgpt' );
			const exchanges = mockExchange();
			renderPage( { query } );
			expect( await findSnackbarTexts() ).toEqual( [
				'Something went wrong when trying to connect with ChatGPT. Please try again.',
			] );
			expect( exchanges ).toEqual( [] );
		}
	);

	test( 'connects ChatGPT once, only after confirmation', async () => {
		enableFlags( 'sign-in-with-chatgpt' );
		const exchanges = mockExchange();
		const connects = mockSocialLogin( 'connect' );
		renderPage( { query: '?service=chatgpt&code=HC&state=SS' } );

		const confirm = await screen.findByRole( 'button', { name: 'Connect ChatGPT' } );
		expect( window.location.search ).toBe( '' );
		expect( screen.getByText( /WordPress.com as testuser/ ) ).toBeVisible();
		expect( connects ).toEqual( [] );
		await userEvent.dblClick( confirm );
		await waitFor( () => expect( connects ).toHaveLength( 1 ) );
		await settle();
		expect( exchanges ).toEqual( [
			expect.objectContaining( { service: 'chatgpt', auth_code: 'HC', state: 'SS' } ),
		] );
		expect( connects ).toEqual( [
			expect.objectContaining( { service: 'chatgpt', access_token: 'GRANT' } ),
		] );
	} );

	test( 'keeps ChatGPT disconnected when confirmation is cancelled', async () => {
		enableFlags( 'sign-in-with-chatgpt' );
		const exchanges = mockExchange();
		const connects = mockSocialLogin( 'connect' );
		renderPage( { query: '?service=chatgpt&code=HC&state=SS' } );
		await userEvent.click( await screen.findByText( 'Cancel' ) );
		expect( screen.queryByRole( 'dialog' ) ).not.toBeInTheDocument();
		expect( exchanges ).toHaveLength( 1 );
		expect( connects ).toEqual( [] );
	} );

	test.each( [ 400, 403 ] )( 'keeps ChatGPT disconnected after a %i response', async ( status ) => {
		enableFlags( 'sign-in-with-chatgpt' );
		mockExchange();
		mockSocialLogin( 'connect', status, {
			error: status === 403 ? 'forbidden' : 'grant_invalid',
			message: 'Expired',
		} );
		renderPage( { query: '?service=chatgpt&code=HC&state=SS' } );
		await userEvent.click( await screen.findByRole( 'button', { name: 'Connect ChatGPT' } ) );
		expect( await findSnackbarTexts() ).toEqual( [ 'Expired' ] );
		expect( screen.queryByRole( 'button', { name: 'Disconnect' } ) ).not.toBeInTheDocument();
	} );

	test( 'counts Apple when available at login even without a Dashboard flag', () => {
		expect( dashboard.features ).not.toHaveProperty( 'sign-in-with-apple' );
		expect( login.features[ 'sign-in-with-apple' ] ).toBe( true );
		const features: Record< string, boolean > = dashboard.features;
		vi.mocked( isEnabled ).mockImplementation( ( flag ) => !! features[ flag ] );
		renderPage( { connections: [ { service: 'chatgpt' }, { service: 'apple' } ] } );
		expect( screen.getAllByRole( 'button', { name: 'Disconnect' } )[ 1 ] ).toBeEnabled();
	} );

	test( 'counts only enabled alternatives when removing ChatGPT', () => {
		const connections = [ { service: 'chatgpt' }, { service: 'paypal' } ];
		nock( API )
			.get( '/rest/v1.1/me/settings' )
			.query( true )
			.reply( 200, { is_passwordless_user: true } );
		const { unmount } = renderPage( { connections } );
		expect( screen.getByRole( 'button', { name: 'Disconnect' } ) ).toBeDisabled();
		unmount();
		enableFlags( 'sign-in-with-paypal' );
		renderPage( { connections } );
		expect( screen.getAllByRole( 'button', { name: 'Disconnect' } )[ 0 ] ).toBeEnabled();
		expect( screen.getByText( /disconnect WordPress.com in ChatGPT/ ) ).toBeVisible();
	} );

	test.each( [
		{ counts: true, flags: [ 'sign-in-with-claude' ] },
		{ counts: false, flags: [] },
	] )( 'counts Claude as another login when enabled: $counts', async ( { counts, flags } ) => {
		enableFlags( ...flags );
		nock( API )
			.get( '/rest/v1.1/me/settings' )
			.query( true )
			.reply( 200, { is_passwordless_user: true } );
		renderPage( { connections: [ { service: 'chatgpt' }, { service: 'claude' } ] } );
		await waitFor( () => {
			expect( !! screen.queryByText( /Set a password or add another login/ ) ).toBe( ! counts );
		} );
		// With Claude off, the ChatGPT row is the only row with a Disconnect button.
		const buttons = screen.getAllByRole( 'button', { name: 'Disconnect' } );
		const chatgpt = counts ? buttons[ 1 ] : buttons[ 0 ];
		expect( buttons ).toHaveLength( counts ? 2 : 1 );
		expect( chatgpt ).toHaveProperty( 'disabled', ! counts );
	} );

	test( 'protects the last login when the user has no password', async () => {
		const settings = nock( API )
			.get( '/rest/v1.1/me/settings' )
			.query( true )
			.reply( 200, { is_passwordless_user: true } );
		renderPage( { connections: [ { service: 'chatgpt' } ] } );
		await waitFor( () => expect( settings.isDone() ).toBe( true ) );
		expect( screen.getByRole( 'button', { name: 'Disconnect' } ) ).toBeDisabled();
		expect( screen.getByText( /Set a password or add another login/ ) ).toBeVisible();
		expect( screen.getByText( /disconnect WordPress.com in ChatGPT/ ) ).toBeVisible();
	} );

	test( 'permits disconnect with a password even when sign-in is disabled', async () => {
		nock( API )
			.get( '/rest/v1.1/me/settings' )
			.query( true )
			.reply( 200, { is_passwordless_user: false } );
		const disconnects = mockSocialLogin( 'disconnect' );
		renderPage( { connections: [ { service: 'chatgpt', service_user_email: 'a@example.com' } ] } );
		expect( screen.getByText( 'a@example.com' ) ).toBeVisible();
		const button = screen.getByRole( 'button', { name: 'Disconnect' } );
		await waitFor( () => expect( button ).toBeEnabled() );
		await userEvent.click( button );
		await userEvent.click( await screen.findByRole( 'button', { name: 'Remove social login' } ) );
		await waitFor( () =>
			expect( disconnects ).toEqual( [ expect.objectContaining( { service: 'chatgpt' } ) ] )
		);
	} );

	test( 'shows a Claude row when sign-in-with-claude is on', () => {
		enableFlags( 'sign-in-with-claude', 'sign-in-with-paypal' );

		renderPage();

		expect( rowTitles() ).toEqual( [ 'Google', 'Apple', 'Claude', 'GitHub', 'PayPal' ] );
		expect( screen.getAllByRole( 'button', { name: 'Connect' } ) ).toHaveLength( 5 );
	} );

	test( 'hides the Claude row when sign-in-with-claude is off', async () => {
		enableFlags( 'sign-in-with-paypal' );
		const exchanges = mockExchange();

		renderPage( { query: '?service=claude&code=HC&state=SS' } );

		expect( rowTitles() ).toEqual( [ 'Google', 'Apple', 'GitHub', 'PayPal' ] );
		await settle();
		expect( exchanges ).toEqual( [] );
	} );

	test( 'exchanges a Claude handoff code once and connects with the grant', async () => {
		enableFlags( 'sign-in-with-claude', 'sign-in-with-paypal' );
		const exchanges = mockExchange();
		const connects = mockSocialLogin( 'connect' );

		renderPage( { query: '?service=claude&code=HC&state=SS' } );

		await waitFor( () => expect( connects ).toHaveLength( 1 ) );
		await settle();
		expect( rowTitles() ).toContain( 'Claude' );
		expect( exchanges ).toEqual( [
			expect.objectContaining( { service: 'claude', auth_code: 'HC', state: 'SS' } ),
		] );
		expect( connects ).toEqual( [
			expect.objectContaining( { service: 'claude', access_token: 'GRANT' } ),
		] );
	} );

	test( 'does not exchange a Claude handoff code when Claude is already connected', async () => {
		enableFlags( 'sign-in-with-claude' );
		const exchanges = mockExchange();

		renderPage( {
			query: '?service=claude&code=HC&state=SS',
			connections: [ { service: 'claude', service_user_email: 'a@example.com' } ],
		} );

		expect( screen.getByRole( 'button', { name: 'Disconnect' } ) ).toBeVisible();
		await settle();
		expect( exchanges ).toEqual( [] );
	} );

	test( 'shows the server message when connecting Claude fails', async () => {
		enableFlags( 'sign-in-with-claude' );
		mockExchange();
		mockSocialLogin( 'connect', 400, GRANT_FAILURE );

		renderPage( { query: '?service=claude&code=HC&state=SS' } );

		expect( await findSnackbarTexts() ).toEqual( [ 'GRANT-MESSAGE' ] );
	} );

	test( 'links to the Connect to Claude page only while Claude is connected', () => {
		enableFlags( 'sign-in-with-claude' );
		// The new-tab indicator adds "(opens in a new tab)" to the accessible name.
		const name = /^Use Claude with your WordPress\.com sites/;

		const { unmount } = renderPage( {
			connections: [
				{ service: 'claude', service_user_email: 'a@example.com' },
				{ service: 'google', service_user_email: 'g@example.com' },
			],
		} );

		expect( screen.getByText( 'a@example.com' ) ).toBeVisible();
		expect( screen.getAllByRole( 'link', { name } ) ).toHaveLength( 1 );
		const link = screen.getByRole( 'link', { name } );
		expect( link ).toHaveAttribute( 'href', 'https://wordpress.com/me/connect-claude' );
		expect( link ).toHaveAttribute( 'target', '_blank' );
		expect( link ).toHaveAttribute( 'rel', expect.stringContaining( 'noopener' ) );
		unmount();

		renderPage();

		expect( screen.getByText( 'Claude' ) ).toBeVisible();
		expect( screen.queryByRole( 'link', { name } ) ).not.toBeInTheDocument();
	} );

	test( 'disconnects Claude with service claude', async () => {
		const user = userEvent.setup();
		enableFlags( 'sign-in-with-claude' );
		const disconnects = mockSocialLogin( 'disconnect' );
		const { recordTracksEvent } = renderPage( {
			connections: [ { service: 'claude', service_user_email: 'a@example.com' } ],
		} );

		expect( screen.getByText( 'a@example.com' ) ).toBeVisible();
		await user.click( screen.getByRole( 'button', { name: 'Disconnect' } ) );
		await user.click( await screen.findByRole( 'button', { name: 'Remove social login' } ) );

		await waitFor( () => expect( disconnects ).toHaveLength( 1 ) );
		await settle();
		expect( disconnects ).toEqual( [ expect.objectContaining( { service: 'claude' } ) ] );
		expect( vi.mocked( recordTracksEvent ).mock.calls ).toEqual( [
			[
				'calypso_dashboard_security_social_logins_disconnect_dialog_open',
				{ social_account_type: 'claude' },
			],
			[
				'calypso_dashboard_security_social_logins_disconnect_click',
				{ social_account_type: 'claude' },
			],
		] );
	} );
} );
