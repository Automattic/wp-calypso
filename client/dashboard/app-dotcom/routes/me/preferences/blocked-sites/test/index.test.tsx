/**
 * @vitest-environment jsdom
 */
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { dispatch } from '@wordpress/data';
import { store as noticesStore } from '@wordpress/notices';
import nock from 'nock';
import Snackbars from '../../../../../../app/snackbars';
import { render, queryClient } from '../../../../../../test-utils';
import PreferencesBlockedSitesScreen from '../index';

const API = 'https://public-api.wordpress.com';
const blockedSite = { ID: 7, name: 'Cat Blog', URL: 'https://cat.example.com' };

function mockBlockedSites( sites: ( typeof blockedSite )[] ) {
	return nock( API ).get( '/wpcom/v2/me/blocks/sites' ).query( true ).reply( 200, { sites } );
}

function mockUnblock( status = 200 ) {
	return nock( API ).post( '/rest/v1.1/me/block/sites/7/delete' ).reply( status, {} );
}

async function unblock() {
	const result = render(
		<>
			<PreferencesBlockedSitesScreen />
			<Snackbars />
		</>
	);
	await userEvent.click( await screen.findByRole( 'button', { name: 'Unblock' } ) );
	return result;
}

// The snackbar also announces its text in the a11y live region.
const getSnackbar = ( text: string ) =>
	screen.getByText( text, { ignore: '.a11y-speak-region, script, style' } );

describe( '<PreferencesBlockedSitesScreen>', () => {
	beforeEach( () => {
		// The notices store outlives each test's render.
		dispatch( noticesStore ).removeAllNotices( 'snackbar' );
	} );

	test( 'removes a site from the list once it is unblocked', async () => {
		const otherSite = { ID: 8, name: 'Dog Blog', URL: 'https://dog.example.com' };
		mockBlockedSites( [ blockedSite, otherSite ] );
		render( <PreferencesBlockedSitesScreen />, { queryClient } );
		expect( await screen.findByText( 'Cat Blog' ) ).toBeVisible();

		mockBlockedSites( [ otherSite ] );
		mockUnblock();
		await userEvent.click( screen.getAllByRole( 'button', { name: 'Unblock' } )[ 0 ] );

		await waitFor( () => expect( screen.queryByText( 'Cat Blog' ) ).not.toBeInTheDocument() );
		expect( screen.getByText( 'Dog Blog' ) ).toBeVisible();
	} );

	test( 'names the unblocked site in the success snackbar', async () => {
		mockBlockedSites( [ blockedSite ] );
		mockUnblock();

		await unblock();

		await waitFor( () => expect( getSnackbar( 'Cat Blog was unblocked.' ) ).toBeVisible() );
	} );

	test( 'names the site in the error snackbar', async () => {
		mockBlockedSites( [ blockedSite ] );
		mockUnblock( 500 );

		await unblock();

		await waitFor( () => expect( getSnackbar( 'Failed to unblock Cat Blog.' ) ).toBeVisible() );
	} );

	test( 'names the site even if the list drops it while the request is pending', async () => {
		mockBlockedSites( [ blockedSite ] );
		let respond: () => void = () => {};
		nock( API )
			.post( '/rest/v1.1/me/block/sites/7/delete' )
			.reply( () => new Promise( ( resolve ) => ( respond = () => resolve( [ 200, {} ] ) ) ) );

		const { queryClient } = await unblock();

		// The list refetches without the site before the unblock request settles, so a
		// message built from the latest render would have no name to show.
		mockBlockedSites( [] );
		await queryClient.invalidateQueries( { queryKey: [ 'me', 'blocked-sites' ] } );
		expect( await screen.findByText( 'No blocked sites' ) ).toBeVisible();
		respond();

		await waitFor( () => expect( getSnackbar( 'Cat Blog was unblocked.' ) ).toBeVisible() );
	} );
} );
