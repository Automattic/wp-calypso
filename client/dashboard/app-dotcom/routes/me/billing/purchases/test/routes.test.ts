/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import {
	mockPreferences,
	mockUserSettings,
	renderRoute,
} from '../../../../test-utils/render-route';
import '../../../../../../me/billing-purchases';

describe( '/me/billing/purchases', () => {
	beforeEach( () => {
		mockPreferences();
		mockUserSettings();
	} );

	test( 'renders', async () => {
		await renderRoute( '/me/billing/purchases' );

		expect( await screen.findByRole( 'heading', { name: 'Active upgrades' } ) ).toBeVisible();
	} );
} );
