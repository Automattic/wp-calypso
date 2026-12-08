/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import { vi } from 'vitest';
import { mockUserSettings, renderRoute } from '../../../../../test-utils/render-route';
import '../../../../../../../me/billing-purchases/add-payment-method';

// The screen loads Stripe.js, which jsdom would otherwise try to load from js.stripe.com.
vi.mock( '@stripe/stripe-js', () => ( { loadStripe: vi.fn( async () => null ) } ) );

describe( '/me/billing/payment-methods/add', () => {
	beforeEach( () => {
		mockUserSettings();
	} );

	test( 'renders', async () => {
		await renderRoute( '/me/billing/payment-methods/add' );

		expect( await screen.findByRole( 'heading', { name: 'Add payment method' } ) ).toBeVisible();
	} );
} );
