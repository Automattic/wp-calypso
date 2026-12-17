/**
 * @vitest-environment jsdom
 */

import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import nock from 'nock';
import { render } from '../../../../../test-utils';
import SiteDeleteModal from '../index';
import type { Site } from '@automattic/api-core';

// A preview site and a site whose plan is still being removed are both Free sites on Atomic.
const site = {
	ID: 123,
	slug: 'example.wpcomstaging.com',
	is_wpcom_atomic: true,
	plan: { is_free: true },
} as Site;

function mockSite(
	previewSites: { blog_id: number; expires_at: number; on_delete?: 'deleted' | 'free_site' }[]
) {
	nock( 'https://public-api.wordpress.com' )
		.get( '/rest/v1.2/upgrades' )
		.query( true )
		.reply( 200, [] )
		.get( '/wpcom/v2/wow-funnel/pending' )
		.query( true )
		.reply( 200, { preview_sites: previewSites } );
}

describe( '<SiteDeleteModal>', () => {
	test( 'deletes a preview site through its own teardown once the owner types its address', async () => {
		const user = userEvent.setup();
		mockSite( [ { blog_id: site.ID, expires_at: Date.UTC( 2026, 11, 16 ) / 1000 } ] );
		const discard = nock( 'https://public-api.wordpress.com' )
			.post( '/wpcom/v2/wow-funnel/pending/discard', { blog_id: site.ID } )
			.query( true )
			.reply( 200, { discarded: true } );

		render( <SiteDeleteModal site={ site } onClose={ () => {} } /> );

		await screen.findByRole( 'dialog', { name: 'Delete site' } );
		await user.type( screen.getByRole( 'textbox' ), site.slug );
		await user.click( screen.getByRole( 'button', { name: 'Delete site' } ) );

		await waitFor( () => expect( discard.isDone() ).toBe( true ) );
	} );

	test( 'says a free site turned into a preview goes back to being one, rather than deleted', async () => {
		const user = userEvent.setup();
		mockSite( [
			{ blog_id: site.ID, expires_at: Date.UTC( 2026, 11, 16 ) / 1000, on_delete: 'free_site' },
		] );
		const discard = nock( 'https://public-api.wordpress.com' )
			.post( '/wpcom/v2/wow-funnel/pending/discard', { blog_id: site.ID } )
			.query( true )
			.reply( 200, { discarded: true } );

		render( <SiteDeleteModal site={ site } onClose={ () => {} } /> );

		const dialog = await screen.findByRole( 'dialog', { name: 'Delete site' } );
		expect( dialog ).toHaveTextContent( /goes back to being one, with its posts, pages and media/ );
		expect( dialog ).not.toHaveTextContent( /Deletion is irreversible/ );
		await user.type( screen.getByRole( 'textbox' ), site.slug );
		await user.click( screen.getByRole( 'button', { name: 'Make it a free site' } ) );

		await waitFor( () => expect( discard.isDone() ).toBe( true ) );
	} );

	test( 'still refuses a Free site on Atomic that is not a preview', async () => {
		mockSite( [] );

		render( <SiteDeleteModal site={ site } onClose={ () => {} } /> );

		expect(
			await screen.findByRole( 'dialog', { name: 'Unable to delete site' } )
		).toHaveTextContent( /still in the process of removing your previous plan/ );
	} );
} );
