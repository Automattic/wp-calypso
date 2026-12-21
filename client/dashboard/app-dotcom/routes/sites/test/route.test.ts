/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import nock from 'nock';
import {
	defaultUser,
	mockPurchases,
	mockSite,
	mockTeams,
	renderRoute,
	testSite,
} from '../../../../test-utils/render-route';
import '..';

describe( '/sites', () => {
	beforeEach( () => {
		mockSite();
		mockPurchases();
		mockTeams();
		nock( 'https://public-api.wordpress.com' )
			.get( '/rest/v1.3/me/sites' )
			.query( true )
			.reply( 200, { sites: [ testSite ] } );
		nock( 'https://public-api.wordpress.com' )
			.get( '/wpcom/v2/experiments/0.1.0/assignments/calypso' )
			.query( true )
			.reply( 200, { variations: {}, ttl: 3600 } );
	} );

	test( 'renders', async () => {
		renderRoute( '/sites', { user: { ...defaultUser, site_count: 1 } } );

		expect( await screen.findByRole( 'heading', { name: 'Sites' } ) ).toBeVisible();
	} );
} );
