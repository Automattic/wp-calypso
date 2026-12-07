/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import { mockUserSettings, renderRoute } from '../../../../test-utils/render-route';
import '../../../../../../me/billing-monetize-subscriptions';

describe( '/me/billing/monetize-subscriptions', () => {
	beforeEach( () => {
		mockUserSettings();
	} );

	test( 'renders', async () => {
		await renderRoute( '/me/billing/monetize-subscriptions' );

		expect(
			await screen.findByRole( 'heading', { name: 'Memberships & donations' } )
		).toBeVisible();
	} );
} );
