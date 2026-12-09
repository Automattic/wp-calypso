/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import nock from 'nock';
import {
	mockMediaStorage,
	mockPreferences,
	mockPurchase,
	mockSite,
	mockSites,
	mockUserSettings,
	renderRoute,
	testSite,
} from '../../../../../test-utils/render-route';
import '..';

describe( '/me/billing/purchases/$purchaseId', () => {
	beforeEach( () => {
		mockPreferences();
		mockUserSettings();
		mockPurchase();
		mockSite();
		mockMediaStorage();
		mockSites();
		nock( 'https://public-api.wordpress.com' )
			.get( `/rest/v1.1/jetpack-blogs/${ testSite.ID }/keys/` )
			.query( true )
			.reply( 200, { keys: {} } );
		nock( 'https://public-api.wordpress.com' )
			.persist()
			.get( '/rest/v1.1/products/' )
			.query( true )
			.reply( 200, {} );
		nock( 'https://public-api.wordpress.com' )
			.get( '/wpcom/v2/upgrades/123/cancel-features' )
			.query( true )
			.reply( 200, { features: [] } );
	} );

	test( 'renders', async () => {
		renderRoute( '/me/billing/purchases/123' );

		expect(
			await screen.findByRole( 'heading', { level: 1, name: 'WordPress.com Premium Plan' } )
		).toBeVisible();
	} );
} );
