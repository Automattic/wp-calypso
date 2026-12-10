/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import nock from 'nock';
import { vi } from 'vitest';
import { mockUserSettings, renderRoute } from '../../../../../../../test-utils/render-route';
import '..';

// The screen loads Stripe.js, which jsdom would otherwise try to load from js.stripe.com.
vi.mock( '@stripe/stripe-js', () => ( { loadStripe: vi.fn( async () => null ) } ) );

describe( '/me/billing/payment-methods/add', () => {
	beforeEach( () => {
		mockUserSettings();
		nock( 'https://public-api.wordpress.com' )
			.get( '/rest/v1.1/me/stripe-configuration' )
			.query( true )
			.reply( 200, {
				js_url: 'https://js.stripe.com/v3/',
				public_key: 'test',
				processor_id: 'test',
			} );
		nock( 'https://public-api.wordpress.com' )
			.get( '/rest/v1.1/domains/supported-countries' )
			.query( true )
			.reply( 200, [] );
	} );

	test( 'renders', async () => {
		renderRoute( '/me/billing/payment-methods/add' );

		expect( await screen.findByRole( 'heading', { name: 'Add payment method' } ) ).toBeVisible();
	} );
} );
