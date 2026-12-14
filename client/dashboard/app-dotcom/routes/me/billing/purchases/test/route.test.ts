/**
 * @vitest-environment jsdom
 */

import { screen, waitFor } from '@testing-library/react';
import nock from 'nock';
import {
	mockPreferences,
	mockSites,
	mockUserSettings,
	renderRoute,
	testPurchase,
} from '../../../../../../test-utils/render-route';
import '..';
import type { Purchase } from '@automattic/api-core';

describe( '/me/billing/purchases', () => {
	beforeEach( () => {
		mockPreferences();
		mockUserSettings();
		mockSites();
		nock( 'https://public-api.wordpress.com' )
			.persist()
			.get( '/rest/v1.2/me/payment-methods' )
			.query( true )
			.reply( 200, [] );
	} );

	function mockPurchases( purchases: Purchase[] = [] ) {
		nock( 'https://public-api.wordpress.com' )
			.persist()
			.get( '/rest/v1.2/upgrades' )
			.query( ( query ) => ! query.type )
			.reply( 200, purchases );
		nock( 'https://public-api.wordpress.com' )
			.persist()
			.get( '/rest/v1.2/upgrades' )
			.query( ( query ) => query.type === 'transferred' )
			.reply( 200, [] );
	}

	test( 'renders', async () => {
		mockPurchases();
		renderRoute( '/me/billing/purchases' );

		expect( await screen.findByRole( 'heading', { name: 'Active upgrades' } ) ).toBeVisible();
	} );

	describe( 'with a renewal payment filter in the URL', () => {
		beforeEach( () => {
			mockPurchases( [
				{ ...testPurchase, ID: 1, product_name: 'WordPress.com Personal' },
				{
					...testPurchase,
					ID: 2,
					is_past_first_auto_renew_attempt_date: true,
					might_still_auto_renew: true,
				},
			] );
		} );

		test( 'shows only the purchases whose renewal payment failed', async () => {
			renderRoute( '/me/billing/purchases?renewalPayment=failed' );

			await waitFor( () => expect( screen.getByText( 'WordPress.com Premium' ) ).toBeVisible() );
			expect( screen.queryByText( 'WordPress.com Personal' ) ).not.toBeInTheDocument();
		} );

		test( 'ignores any other value', async () => {
			renderRoute( '/me/billing/purchases?renewalPayment=ok' );

			await waitFor( () => expect( screen.getByText( 'WordPress.com Premium' ) ).toBeVisible() );
			expect( screen.getByText( 'WordPress.com Personal' ) ).toBeVisible();
		} );
	} );
} );
