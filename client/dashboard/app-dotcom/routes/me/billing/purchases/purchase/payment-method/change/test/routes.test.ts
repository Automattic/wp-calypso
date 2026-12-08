/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import { vi } from 'vitest';
import {
	mockPurchase,
	mockUserSettings,
	renderRoute,
} from '../../../../../../../test-utils/render-route';
import '../../../../../../../../../me/billing-purchases/change-payment-method';

// The screen loads Stripe.js, which jsdom would otherwise try to load from js.stripe.com.
vi.mock( '@stripe/stripe-js', () => ( { loadStripe: vi.fn( async () => null ) } ) );

describe( '/me/billing/purchases/$purchaseId/payment-method/change', () => {
	beforeEach( () => {
		mockUserSettings();
		mockPurchase();
	} );

	test( 'renders', async () => {
		await renderRoute( '/me/billing/purchases/123/payment-method/change' );

		expect( await screen.findByRole( 'heading', { name: 'Add payment method' } ) ).toBeVisible();
	} );
} );
