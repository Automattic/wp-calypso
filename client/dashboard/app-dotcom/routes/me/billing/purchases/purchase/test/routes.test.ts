/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import {
	mockPreferences,
	mockPurchase,
	mockSite,
	mockUserSettings,
	renderRoute,
} from '../../../../../test-utils/render-route';
import '../../../../../../../me/billing-purchases/purchase-settings';

describe( '/me/billing/purchases/$purchaseId', () => {
	beforeEach( () => {
		mockPreferences();
		mockUserSettings();
		mockPurchase();
		mockSite();
	} );

	test( 'renders', async () => {
		await renderRoute( '/me/billing/purchases/123' );

		expect(
			await screen.findByRole( 'heading', { level: 1, name: 'WordPress.com Premium Plan' } )
		).toBeVisible();
	} );
} );
