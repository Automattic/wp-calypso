/**
 * @vitest-environment jsdom
 */

import '@testing-library/jest-dom';
import { queryClient } from '@automattic/api-queries';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import nock from 'nock';
import BlockedSites from '..';
import { render } from '../../../test-utils';

const API_BASE = 'https://public-api.wordpress.com';

test( 'removes a site from the list once it is unblocked', async () => {
	let sites = [
		{ ID: 1, URL: 'https://one.example', name: 'Site One' },
		{ ID: 2, URL: 'https://two.example', name: 'Site Two' },
	];
	nock( API_BASE )
		.persist()
		.get( '/wpcom/v2/me/blocks/sites' )
		.query( true )
		.reply( 200, () => ( { sites } ) );
	nock( API_BASE )
		.post( '/rest/v1.1/me/block/sites/1/delete' )
		.reply( 200, () => {
			sites = sites.filter( ( s ) => s.ID !== 1 );
			return { success: true };
		} );

	render( <BlockedSites />, { queryClient } );
	expect( await screen.findByText( 'Site One' ) ).toBeVisible();
	const buttons = screen.getAllByRole( 'button', { name: 'Unblock' } );
	await userEvent.click( buttons[ 0 ] );
	await waitFor( () => expect( nock.isDone() ).toBe( true ) );
	await waitFor( () => expect( screen.queryByText( 'Site One' ) ).not.toBeInTheDocument(), {
		timeout: 3000,
	} );
	expect( screen.getByText( 'Site Two' ) ).toBeVisible();
} );
