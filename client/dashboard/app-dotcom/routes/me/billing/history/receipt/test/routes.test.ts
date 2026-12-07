/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import nock from 'nock';
import { mockUserSettings, renderRoute } from '../../../../../test-utils/render-route';
import '../../../../../../../me/billing-history/receipt';

describe( '/me/billing/history/$receiptId', () => {
	beforeEach( () => {
		mockUserSettings();
		nock( 'https://public-api.wordpress.com' )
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
			.get( '/rest/v1.3/me/billing-history/past' )
			.query( true )
			.reply( 200, { billing_history: [] } );
		nock( 'https://public-api.wordpress.com' )
			.get( '/rest/v1.1/me/vat-info' )
			.query( true )
			.reply( 200, {} );
		nock( 'https://public-api.wordpress.com' )
			.get( '/rest/v1.1/domains/supported-countries' )
			.query( true )
			.reply( 200, [] );
	} );

	test( 'renders', async () => {
		await renderRoute( '/me/billing/history/123' );

		expect( await screen.findByRole( 'heading', { name: 'Receipt' } ) ).toBeVisible();
	} );
} );
