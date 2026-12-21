/**
 * @vitest-environment jsdom
 */

import config from '@automattic/calypso-config';
import { screen } from '@testing-library/react';
import {
	mockPurchase,
	mockSites,
	mockUserSettings,
	renderRoute,
	testPurchase,
} from '../../../../../../../../test-utils/render-route';
import '..';

describe( '/me/billing/purchases/$purchaseId/move', () => {
	beforeEach( () => {
		config.enable( 'purchases/site-transfer' );
		mockUserSettings();
		mockPurchase();
		mockSites();
	} );

	afterEach( () => {
		config.disable( 'purchases/site-transfer' );
	} );

	test( 'renders', async () => {
		renderRoute( `/me/billing/purchases/${ testPurchase.ID }/move` );

		expect( await screen.findByRole( 'heading', { name: 'Move to another site' } ) ).toBeVisible();
	} );
} );
