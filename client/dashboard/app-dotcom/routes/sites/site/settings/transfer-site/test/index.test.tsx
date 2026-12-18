/**
 * @vitest-environment jsdom
 */

import { siteBySlugQuery } from '@automattic/api-queries';
import { screen, waitFor } from '@testing-library/react';
import nock from 'nock';
import SiteSettingsTransferSiteScreen from '..';
import { queryClient, render } from '../../../../../../../test-utils';
import type { Site } from '@automattic/api-core';

const site = { ID: 123, slug: 'example.wordpress.com' } as Site;

describe( '<SiteSettingsTransferSiteScreen>', () => {
	afterEach( () => {
		window.history.replaceState( null, '', '/' );
	} );

	test( 'shows that the invitation was sent and removes the hash, so a reload does not send it again', async () => {
		window.history.replaceState( null, '', '/?site-transfer-confirm=abc123' );
		queryClient.setQueryData( siteBySlugQuery( site.slug ).queryKey, site );
		nock( 'https://public-api.wordpress.com' )
			.post( '/wpcom/v2/sites/123/site-owner-transfer/confirm', { hash: 'abc123' } )
			.reply( 200, { transfer: false, email_sent: true, new_owner_email: 'new@example.com' } );

		render( <SiteSettingsTransferSiteScreen siteSlug={ site.slug } />, { queryClient } );

		expect( await screen.findByText( 'new@example.com' ) ).toBeVisible();
		await waitFor( () => expect( window.location.search ).toBe( '' ) );
		expect( screen.getByText( 'new@example.com' ) ).toBeVisible();
	} );
} );
