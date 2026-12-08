/**
 * @vitest-environment jsdom
 */

import config from '@automattic/calypso-config';
import { screen } from '@testing-library/react';
import nock from 'nock';
import {
	mockPurchase,
	mockUserSettings,
	renderRoute,
	testPurchase,
} from '../../../../../../../test-utils/render-route';
import '../../../../../../../../../me/billing-purchases/site-level-actions';

describe( '/me/billing/purchases/$purchaseId/site-actions/$action', () => {
	beforeEach( () => {
		config.enable( 'purchases/split-cancel-remove' );
		mockUserSettings();
		mockPurchase();
		nock( 'https://public-api.wordpress.com' )
			.get( '/rest/v1.2/upgrades' )
			.query( ( query ) => ! query.type && ! query.site )
			.reply( 200, [ testPurchase, { ...testPurchase, ID: 456, product_name: 'Premium Theme' } ] );
	} );

	afterEach( () => {
		config.disable( 'purchases/split-cancel-remove' );
	} );

	test( 'renders', async () => {
		await renderRoute( '/me/billing/purchases/123/site-actions/cancel' );

		expect( await screen.findByRole( 'heading', { name: 'Cancel subscriptions' } ) ).toBeVisible();
	} );
} );
