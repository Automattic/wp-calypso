/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import nock from 'nock';
import {
	mockPurchases,
	mockSites,
	mockUserSettings,
	renderRoute,
} from '../../../../../../test-utils/render-route';
import '..';

describe( '/me/billing/purchases', () => {
	beforeEach( () => {
		mockUserSettings();
		mockSites();
		nock( 'https://public-api.wordpress.com' )
			.persist()
			.get( '/rest/v1.2/me/payment-methods' )
			.query( true )
			.reply( 200, [] );
		mockPurchases();
		nock( 'https://public-api.wordpress.com' )
			.persist()
			.get( '/rest/v1.2/upgrades' )
			.query( ( query ) => query.type === 'transferred' )
			.reply( 200, [] );
	} );

	test( 'renders', async () => {
		renderRoute( '/me/billing/purchases' );

		expect( await screen.findByRole( 'heading', { name: 'Active upgrades' } ) ).toBeVisible();
	} );
} );
