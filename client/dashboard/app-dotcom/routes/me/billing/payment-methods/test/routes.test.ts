/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import { mockUserSettings, renderRoute } from '../../../../test-utils/render-route';
import '../../../../../../me/billing-payment-methods';

describe( '/me/billing/payment-methods', () => {
	beforeEach( () => {
		mockUserSettings();
	} );

	test( 'renders', async () => {
		await renderRoute( '/me/billing/payment-methods' );

		expect( await screen.findByRole( 'heading', { name: 'Payment methods' } ) ).toBeVisible();
	} );
} );
