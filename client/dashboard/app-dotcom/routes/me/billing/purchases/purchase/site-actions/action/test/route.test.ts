/**
 * @vitest-environment jsdom
 */

import config from '@automattic/calypso-config';
import { screen } from '@testing-library/react';
import {
	mockPurchase,
	mockPurchases,
	mockUserSettings,
	renderRoute,
	testPurchase,
} from '../../../../../../../../../test-utils/render-route';
import '..';

describe( '/me/billing/purchases/$purchaseId/site-actions/$action', () => {
	beforeEach( () => {
		config.enable( 'purchases/split-cancel-remove' );
		mockUserSettings();
		mockPurchase();
		mockPurchases( [ testPurchase, { ...testPurchase, ID: 456, product_name: 'Premium Theme' } ] );
	} );

	afterEach( () => {
		config.disable( 'purchases/split-cancel-remove' );
	} );

	test( 'renders', async () => {
		renderRoute( `/me/billing/purchases/${ testPurchase.ID }/site-actions/cancel` );

		expect( await screen.findByRole( 'heading', { name: 'Cancel subscriptions' } ) ).toBeVisible();
	} );
} );
