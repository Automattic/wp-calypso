/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import { mockUserSettings, renderRoute } from '../../../test-utils/render-route';
import '../../../../../me/billing';

describe( '/me/billing', () => {
	beforeEach( () => {
		mockUserSettings();
	} );

	test( 'renders', async () => {
		await renderRoute( '/me/billing' );

		expect( await screen.findByRole( 'heading', { name: 'Billing' } ) ).toBeVisible();
	} );
} );
