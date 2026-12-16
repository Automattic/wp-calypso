/**
 * @vitest-environment jsdom
 */
import { isEnabled } from '@automattic/calypso-config';
import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { dispatch } from '@wordpress/data';
import { store as noticesStore } from '@wordpress/notices';
import nock from 'nock';
import { vi } from 'vitest';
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
const CLAUDE_QUERY = '?signin_claude=1';
const GRANT_FAILURE = { error: 'claude_grant_invalid', message: 'GRANT-MESSAGE' };

const enableFlags = ( ...flags: string[] ) =>
	vi.mocked( isEnabled ).mockImplementation( ( flag ) => flags.includes( flag ) );

function renderPage( { query = '', connections = [] as object[] } = {} ) {
	window.history.pushState( {}, '', PAGE + query );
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
		.getAllByText( /^(Google|Apple|Claude|GitHub|PayPal)$/ )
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
	} );

	test( 'hides the Claude row when the URL does not ask for it', () => {
		enableFlags( 'sign-in-with-claude', 'sign-in-with-paypal' );

		renderPage( { connections: [ { service: 'claude', service_user_email: 'a@example.com' } ] } );

		expect( rowTitles() ).toEqual( [ 'Google', 'Apple', 'GitHub', 'PayPal' ] );
	} );

	test( 'shows a Claude row when the URL asks for it', () => {
		enableFlags( 'sign-in-with-claude', 'sign-in-with-paypal' );

		renderPage( { query: CLAUDE_QUERY } );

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
			query: CLAUDE_QUERY,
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

		renderPage( { query: CLAUDE_QUERY } );

		expect( screen.getByText( 'Claude' ) ).toBeVisible();
		expect( screen.queryByRole( 'link', { name } ) ).not.toBeInTheDocument();
	} );

	test( 'disconnects Claude with service claude', async () => {
		const user = userEvent.setup();
		enableFlags( 'sign-in-with-claude' );
		const disconnects = mockSocialLogin( 'disconnect' );
		const { recordTracksEvent } = renderPage( {
			query: CLAUDE_QUERY,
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
