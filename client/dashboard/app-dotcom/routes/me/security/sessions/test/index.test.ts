/**
 * @vitest-environment jsdom
 */

import config from '@automattic/calypso-config';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import nock from 'nock';
import {
	mockTeams,
	mockUserSettings,
	renderRoute,
} from '../../../../../../test-utils/render-route';
import '..';

describe( '<SecuritySessionsScreen>', () => {
	afterEach( () => config.disable( 'me/sessions' ) );

	async function confirmSessionLogout( status: number ) {
		const user = userEvent.setup();
		config.enable( 'me/sessions' );
		mockUserSettings( { two_step_enabled: true } );
		mockTeams( [ { slug: 'a8c' } ] );
		const current = {
			session_id: 'current',
			is_current: true,
			active: true,
			expires_at: '2099-01-01T00:00:00Z',
			device: { platform: 'Windows' },
		};
		const other = {
			...current,
			session_id: 'other',
			is_current: false,
			device: { platform: 'Linux' },
		};
		const api = nock( 'https://public-api.wordpress.com' );
		api.get( '/wpcom/v2/me/sessions' ).query( true ).reply( 200, [ current, other ] );
		const logout = nock( 'https://public-api.wordpress.com' )
			.delete( '/wpcom/v2/me/sessions/other' )
			.query( true )
			.reply( status, status === 204 ? undefined : { code: 'error', message: 'Request failed.' } );
		if ( status !== 500 ) {
			api.get( '/wpcom/v2/me/sessions' ).query( true ).reply( 200, [ current ] );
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
