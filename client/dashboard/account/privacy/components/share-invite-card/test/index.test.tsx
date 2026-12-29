/**
 * @vitest-environment jsdom
 */

import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { dispatch } from '@wordpress/data';
import { store as noticesStore } from '@wordpress/notices';
import nock from 'nock';
import ShareInviteCard from '..';
import Snackbars from '../../../../../app/snackbars';
import { render } from '../../../../../test-utils';

const API = 'https://public-api.wordpress.com';

function mockUserSettings( data: Record< string, unknown > ) {
	return nock( API ).get( '/rest/v1.1/me/settings' ).query( true ).reply( 200, data );
}

function renderCard() {
	render(
		<>
			<ShareInviteCard />
			<Snackbars />
		</>
	);
}

// The form re-renders its toggle once the settings arrive, so find it after that.
async function findToggleOnceLoaded( settingsRequest: nock.Scope ) {
	await waitFor( () => expect( settingsRequest.isDone() ).toBe( true ) );
	return screen.findByRole( 'checkbox', { name: 'Show me on links I share' } );
}

describe( '<ShareInviteCard>', () => {
	beforeEach( () => {
		dispatch( noticesStore ).removeAllNotices( 'snackbar' );
	} );

	test( 'is on when the setting is unset', async () => {
		renderCard();

		expect( await findToggleOnceLoaded( mockUserSettings( {} ) ) ).toBeChecked();
	} );

	test( 'is off when the user turned it off', async () => {
		renderCard();

		expect(
			await findToggleOnceLoaded( mockUserSettings( { share_invite_enabled: false } ) )
		).not.toBeChecked();
	} );

	test( 'turns showing your name off and confirms it', async () => {
		const settings = mockUserSettings( { share_invite_enabled: true } );
		const off = nock( API )
			.post( '/rest/v1.1/me/settings', { share_invite_enabled: false } )
			.reply( 200, { share_invite_enabled: false } );
		renderCard();

		await userEvent.click( await findToggleOnceLoaded( settings ) );

		await waitFor( () => expect( off.isDone() ).toBe( true ) );
		const snackbar = await screen.findByRole( 'button', { name: 'Dismiss this notice' } );
		expect( snackbar ).toHaveTextContent( 'Your links won’t show your name.' );
	} );
} );
