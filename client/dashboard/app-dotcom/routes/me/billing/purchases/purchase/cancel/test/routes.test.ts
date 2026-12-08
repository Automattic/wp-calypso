/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import nock from 'nock';
import {
	mockPurchase,
	mockUserSettings,
	renderRoute,
	testPurchase,
	testSite,
} from '../../../../../../test-utils/render-route';
import '../../../../../../../../me/billing-purchases/cancel-purchase';

describe( '/me/billing/purchases/$purchaseId/cancel', () => {
	beforeEach( () => {
		mockUserSettings();
		mockPurchase();
		nock( 'https://public-api.wordpress.com' )
			.get( '/rest/v1.1/products/' )
			.query( true )
			.reply( 200, {} );
		nock( 'https://public-api.wordpress.com' )
			.get( '/rest/v1.5/plans' )
			.query( true )
			.reply( 200, [] );
		nock( 'https://public-api.wordpress.com' )
			.get( `/wpcom/v2/upgrades/${ testPurchase.ID }/cancel-features` )
			.query( true )
			.reply( 200, [] );
		nock( 'https://public-api.wordpress.com' )
			.get( `/rest/v1.1/sites/${ testSite.ID }` )
			.query( true )
			.reply( 200, testSite );
	} );

	test( 'renders', async () => {
		await renderRoute( '/me/billing/purchases/123/cancel' );

		expect( await screen.findByRole( 'heading', { name: 'Cancel subscription' } ) ).toBeVisible();
	} );
} );
