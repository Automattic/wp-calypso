/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import nock from 'nock';
import {
	mockSites,
	mockSupportedCountries,
	mockUserSettings,
	renderRoute,
} from '../../../../../../../test-utils/render-route';
import '..';

describe( '/me/billing/history/$receiptId', () => {
	beforeEach( () => {
		mockUserSettings();
		mockSupportedCountries();
		nock( 'https://public-api.wordpress.com' )
			.persist()
			.get( '/rest/v1.3/me/billing-history/past' )
			.query( true )
			.reply( 200, { billing_history: [] } );
	} );

	test( 'renders', async () => {
		nock( 'https://public-api.wordpress.com' )
			.persist()
			.get( '/rest/v1.2/me/billing-history/receipt/123' )
			.query( true )
			.reply( 200, {
				id: '123',
				amount: 10,
				currency: 'USD',
				date: '2026-01-01',
				service: 'WordPress.com',
				items: [],
				tax: 0,
				cc_num: 'XXXX',
			} );
		nock( 'https://public-api.wordpress.com' )
			.persist()
			.get( '/rest/v1.1/me/vat-info' )
			.query( true )
			.reply( 200, {} );

		renderRoute( '/me/billing/history/123' );

		expect( await screen.findByRole( 'heading', { name: 'Receipt' } ) ).toBeVisible();
	} );

	test( 'redirects a non-numeric receipt ID to the billing history', async () => {
		mockSites();

		const { router } = renderRoute( '/me/billing/history/purchases' );

		expect( await screen.findByRole( 'heading', { name: 'Billing history' } ) ).toBeVisible();
		expect( router.state.location.pathname ).toBe( '/me/billing/history' );
	} );

	test( 'shows not found for a receipt the API does not return', async () => {
		nock( 'https://public-api.wordpress.com' )
			.get( '/rest/v1.2/me/billing-history/receipt/456' )
			.query( true )
			.reply( 404, { error: 'unknown_receipt', message: 'Receipt not found.' } );
		nock( 'https://public-api.wordpress.com' )
			.get( '/rest/v1.1/me/vat-info' )
			.query( true )
			.reply( 200, {} );

		renderRoute( '/me/billing/history/456' );

		expect( await screen.findByRole( 'heading', { name: '404 Not Found' } ) ).toBeVisible();
	} );
} );
