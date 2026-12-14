/**
 * @vitest-environment jsdom
 */
import { agencySitesQueryKey } from '@automattic/api-queries';
import { QueryClient } from '@tanstack/react-query';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { dispatch } from '@wordpress/data';
import { store as noticesStore } from '@wordpress/notices';
import nock from 'nock';
import { vi } from 'vitest';
import Snackbars from '../../../app/snackbars';
import { render } from '../../../test-utils';
import RemoveSiteModal from '../remove-site-modal';
import type { AgencySite } from '@automattic/api-core';

const API = 'https://public-api.wordpress.com';

const site = { blog_id: 1, a4a_site_id: 42, url: 'example.com', is_atomic: true } as AgencySite;

function mockAgency() {
	nock( API )
		.persist()
		.get( '/wpcom/v2/agency' )
		.reply( 200, [ { id: 7 } ] );
}

// The endpoint answers a bare `true` on success, not `{ success: true }`, which
// nock won't take as a reply body — so serialize it the way the wire does.
function mockRemoval( status: number, body: unknown = true ) {
	return nock( `${ API }:443` )
		.delete( '/wpcom/v2/agency/7/sites/42' )
		.reply( status, JSON.stringify( body ), { 'content-type': 'application/json' } );
}

// The button waits for the active agency, whose id the request path needs.
async function findEnabledRemoveButton() {
	const button = await screen.findByRole( 'button', { name: 'Remove site' } );
	await waitFor( () => expect( button ).toBeEnabled() );
	return button;
}

describe( '<RemoveSiteModal>', () => {
	beforeEach( () => {
		dispatch( noticesStore ).removeAllNotices( 'snackbar' );
	} );

	test( 'removes the site and closes', async () => {
		mockAgency();
		const removal = mockRemoval( 200 );
		const closeModal = vi.fn();

		render( <RemoveSiteModal site={ site } closeModal={ closeModal } /> );
		await userEvent.click( await findEnabledRemoveButton() );

		await waitFor( () => expect( closeModal ).toHaveBeenCalled(), { timeout: 5000 } );
		expect( removal.isDone() ).toBe( true );
	} );

	// The sites list takes a moment to drop the site, and closing before it has
	// leaves the removed row on screen.
	test( 'stays open until the sites list has been refreshed', async () => {
		mockAgency();
		mockRemoval( 200 );
		const closeModal = vi.fn();

		render( <RemoveSiteModal site={ site } closeModal={ closeModal } /> );
		const button = await findEnabledRemoveButton();
		await userEvent.click( button );

		await waitFor( () => expect( button ).toBeDisabled() );
		expect( closeModal ).not.toHaveBeenCalled();

		await waitFor( () => expect( closeModal ).toHaveBeenCalled(), { timeout: 5000 } );
	} );

	// A caller on the removed site's own page leaves it before the list refresh
	// drops the site out from under that page.
	test( 'hands off to the caller before the sites list refreshes', async () => {
		mockAgency();
		mockRemoval( 200 );
		const queryClient = new QueryClient( { defaultOptions: { queries: { retry: false } } } );
		queryClient.setQueryData( agencySitesQueryKey, [] );
		let wasListRefreshed: boolean | undefined;
		const onRemoved = vi.fn( () => {
			wasListRefreshed = queryClient.getQueryState( agencySitesQueryKey )?.isInvalidated;
		} );

		render( <RemoveSiteModal site={ site } onRemoved={ onRemoved } />, { queryClient } );
		await userEvent.click( await findEnabledRemoveButton() );

		await waitFor( () => expect( onRemoved ).toHaveBeenCalled(), { timeout: 5000 } );
		expect( wasListRefreshed ).toBe( false );
	} );

	test( 'stays open when the removal fails', async () => {
		mockAgency();
		const removal = mockRemoval( 403, { message: 'You are not allowed to do that.' } );
		const closeModal = vi.fn();

		render(
			<>
				<RemoveSiteModal site={ site } closeModal={ closeModal } />
				<Snackbars />
			</>
		);
		await userEvent.click( await findEnabledRemoveButton() );

		await waitFor( () => expect( removal.isDone() ).toBe( true ) );
		expect( closeModal ).not.toHaveBeenCalled();
		expect( await findEnabledRemoveButton() ).toBeVisible();
		const snackbar = await screen.findByRole( 'button', { name: 'Dismiss this notice' } );
		expect( snackbar ).toHaveTextContent( 'You are not allowed to do that.' );
		expect( snackbar ).toHaveClass( 'is-error' );
	} );

	test( 'stays open when the removal is declined with a 200', async () => {
		mockAgency();
		const removal = mockRemoval( 200, false );
		const closeModal = vi.fn();

		render(
			<>
				<RemoveSiteModal site={ site } closeModal={ closeModal } />
				<Snackbars />
			</>
		);
		await userEvent.click( await findEnabledRemoveButton() );

		await waitFor( () => expect( removal.isDone() ).toBe( true ) );
		expect( closeModal ).not.toHaveBeenCalled();
		expect( await findEnabledRemoveButton() ).toBeVisible();
		const snackbar = await screen.findByRole( 'button', { name: 'Dismiss this notice' } );
		expect( snackbar ).toHaveTextContent( 'Failed to remove site.' );
		expect( snackbar ).toHaveClass( 'is-error' );
	} );

	test( 'cannot remove a site that is still being set up', async () => {
		mockAgency();

		render( <RemoveSiteModal site={ { ...site, a4a_site_id: undefined } } /> );

		expect(
			await screen.findByText(
				'example.com can’t be removed yet because it is still being set up.'
			)
		).toBeVisible();
		expect( screen.getByRole( 'button', { name: 'Remove site' } ) ).toBeDisabled();
	} );
} );
