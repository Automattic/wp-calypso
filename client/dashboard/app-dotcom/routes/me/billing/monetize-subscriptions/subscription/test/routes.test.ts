/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import { mockUserSettings, renderRoute } from '../../../../../test-utils/render-route';
import '..';

describe( '/me/billing/monetize-subscriptions/$subscriptionId', () => {
	beforeEach( () => {
		mockUserSettings();
	} );

	test( 'renders', async () => {
		await renderRoute( '/me/billing/monetize-subscriptions/123' );

		expect( await screen.findByRole( 'heading', { name: 'Product details' } ) ).toBeVisible();
	} );
} );
