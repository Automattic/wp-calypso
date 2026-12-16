/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import nock from 'nock';
import {
	mockMediaStorage,
	mockPurchase,
	mockSite,
	mockSites,
	mockUserSettings,
	renderRoute,
	testPurchase,
	testSite,
} from '../../../../../../../test-utils/render-route';
import '..';

function mockPurchaseSite() {
	mockSite();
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
		.get( `/wpcom/v2/upgrades/${ testPurchase.ID }/cancel-features` )
		.query( true )
		.reply( 200, { features: [] } );
}

describe( '/me/billing/purchases/$purchaseId', () => {
	beforeEach( () => {
		mockUserSettings();
	} );

	test( 'renders', async () => {
		mockPurchase();
		mockPurchaseSite();
		mockMediaStorage();

		renderRoute( `/me/billing/purchases/${ testPurchase.ID }` );

		expect(
			await screen.findByRole( 'heading', { level: 1, name: 'WordPress.com Premium Plan' } )
		).toBeVisible();
	} );

	test( 'renders when the user can’t read the site’s media storage', async () => {
		mockPurchase();
		mockPurchaseSite();
		const mediaStorage = nock( 'https://public-api.wordpress.com' )
			.persist()
			.get( `/rest/v1.1/sites/${ testSite.ID }/media-storage` )
			.query( true )
			.reply( 403, { error: 'unauthorized', message: 'User cannot view media storage limits' } );

		renderRoute( `/me/billing/purchases/${ testPurchase.ID }` );

		expect(
			await screen.findByRole( 'heading', { level: 1, name: 'WordPress.com Premium Plan' } )
		).toBeVisible();
		expect( mediaStorage.isDone() ).toBe( true );
	} );

	test( 'redirects the sub-pages of a gifted plan to the purchase', async () => {
		mockPurchase( { ...testPurchase, blog_id: 456, is_attached_to_holding_site: true } );
		nock( 'https://public-api.wordpress.com' )
			.persist()
			.get( '/wpcom/v2/gifts/456' )
			.query( true )
			.reply( 200, { recipient_name: 'Lena' } );

		const { router } = renderRoute( `/me/billing/purchases/${ testPurchase.ID }/cancel` );

		expect(
			await screen.findByRole( 'heading', { name: 'Gift: WordPress.com Premium for Lena' } )
		).toBeVisible();
		expect( router.state.location.pathname ).toBe( `/me/billing/purchases/${ testPurchase.ID }` );
	} );
} );
