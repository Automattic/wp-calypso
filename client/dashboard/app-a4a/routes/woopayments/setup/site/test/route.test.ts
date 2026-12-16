/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import nock from 'nock';
import {
	mockAgencySitesWithPlugins,
	mockLicenses,
	mockSite,
	renderRoute,
	testSite,
} from '../../../../../../test-utils/render-route';
import '../../../../../../agency/earn/woopayments/setup';
import '../../../../../../agency/layout';
import type { AgencySiteWithPlugin } from '@automattic/api-core';

describe( '/woopayments/setup/$siteId', () => {
	test( 'renders', async () => {
		mockSite();
		mockAgencySitesWithPlugins( [ { blog_id: testSite.ID } as AgencySiteWithPlugin ] );
		mockLicenses();
		nock( 'https://public-api.wordpress.com' )
			.get( `/wp/v2/sites/${ testSite.ID }/plugins` )
			.query( true )
			.reply( 200, [] );

		renderRoute( `/woopayments/setup/${ testSite.ID }`, { app: 'a4a' } );

		expect( await screen.findByRole( 'heading', { name: 'Set up WooPayments' } ) ).toBeVisible();
	} );
} );
