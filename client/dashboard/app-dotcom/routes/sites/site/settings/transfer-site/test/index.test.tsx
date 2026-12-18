/**
 * @vitest-environment jsdom
 */

import { siteBySlugQuery } from '@automattic/api-queries';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import nock from 'nock';
import { useState } from 'react';
import SiteSettingsTransferSiteScreen from '..';
import { queryClient, render } from '../../../../../../../test-utils';
import type { Site } from '@automattic/api-core';

const site = { ID: 123, slug: 'example.wordpress.com' } as Site;
const otherSite = { ID: 456, slug: 'other.wordpress.com' } as Site;

function ScreenWithSiteSwitcher() {
	const [ siteSlug, setSiteSlug ] = useState( site.slug );
	return (
		<>
			<button onClick={ () => setSiteSlug( otherSite.slug ) }>Switch site</button>
			<SiteSettingsTransferSiteScreen siteSlug={ siteSlug } />
		</>
	);
}

describe( '<SiteSettingsTransferSiteScreen>', () => {
	beforeEach( () => {
		window.history.replaceState( null, '', '/?site-transfer-confirm=abc123' );
		queryClient.setQueryData( siteBySlugQuery( site.slug ).queryKey, site );
		nock( 'https://public-api.wordpress.com' )
			.post( '/wpcom/v2/sites/123/site-owner-transfer/confirm', { hash: 'abc123' } )
			.reply( 200, { transfer: false, email_sent: true, new_owner_email: 'new@example.com' } );
	} );

	afterEach( () => {
		window.history.replaceState( null, '', '/' );
	} );

	test( 'shows that the invitation was sent and removes the hash, so a reload does not send it again', async () => {
		render( <SiteSettingsTransferSiteScreen siteSlug={ site.slug } />, { queryClient } );

		expect( await screen.findByText( 'new@example.com' ) ).toBeVisible();
		await waitFor( () => expect( window.location.search ).toBe( '' ) );
		expect( screen.getByText( 'new@example.com' ) ).toBeVisible();
	} );

	test( 'shows the empty form after switching to another site', async () => {
		const user = userEvent.setup();
		queryClient.setQueryData( siteBySlugQuery( otherSite.slug ).queryKey, otherSite );

		render( <ScreenWithSiteSwitcher />, { queryClient } );
		expect( await screen.findByText( 'new@example.com' ) ).toBeVisible();

		await user.click( screen.getByRole( 'button', { name: 'Switch site' } ) );

		expect( await screen.findByRole( 'heading', { name: 'Confirm new owner' } ) ).toBeVisible();
		expect( screen.getByText( otherSite.slug ) ).toBeVisible();
	} );
} );
