/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import nock from 'nock';
import { vi } from 'vitest';
import {
	mockPurchase,
	mockUserSettings,
	renderRoute,
} from '../../../../../../../../../test-utils/render-route';
import '..';

// The screen loads Stripe.js, which jsdom would otherwise try to load from js.stripe.com.
vi.mock( '@stripe/stripe-js', () => ( { loadStripe: vi.fn( async () => null ) } ) );

describe( '/me/billing/purchases/$purchaseId/payment-method/change', () => {
	beforeEach( () => {
		mockUserSettings();
		mockPurchase();
		nock( 'https://public-api.wordpress.com' )
			.persist()
			.get( '/rest/v1.1/me/allowed-payment-methods' )
			.query( true )
			.reply( 200, [] );
		nock( 'https://public-api.wordpress.com' )
			.get( '/rest/v1.1/me/stripe-configuration' )
			.query( true )
			.reply( 200, {
				js_url: 'https://js.stripe.com/v3/',
				public_key: 'test',
				processor_id: 'test',
			} );
		nock( 'https://public-api.wordpress.com' )
			.persist()
			.get( '/rest/v1.2/me/payment-methods' )
			.query( true )
			.reply( 200, [] );
		nock( 'https://public-api.wordpress.com' )
			.get( '/rest/v1.1/domains/supported-countries' )
			.query( true )
			.reply( 200, [] );
	} );

	test( 'renders', async () => {
		renderRoute( '/me/billing/purchases/123/payment-method/change' );

		expect( await screen.findByRole( 'heading', { name: 'Add payment method' } ) ).toBeVisible();
	} );
} );
