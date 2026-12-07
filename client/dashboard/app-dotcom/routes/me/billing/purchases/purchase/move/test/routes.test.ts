/**
 * @vitest-environment jsdom
 */

import config from '@automattic/calypso-config';
import { screen } from '@testing-library/react';
import {
	mockPurchase,
	mockUserSettings,
	renderRoute,
} from '../../../../../../test-utils/render-route';
import '../../../../../../../../me/billing-purchases/move-purchase';

describe( '/me/billing/purchases/$purchaseId/move', () => {
	beforeEach( () => {
		config.enable( 'purchases/site-transfer' );
		mockUserSettings();
		mockPurchase();
	} );

	afterEach( () => {
		config.disable( 'purchases/site-transfer' );
	} );

	test( 'renders', async () => {
		await renderRoute( '/me/billing/purchases/123/move' );

		expect( await screen.findByRole( 'heading', { name: 'Move to another site' } ) ).toBeVisible();
	} );
} );
