/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import { mockUserSettings, renderRoute } from '../../../../test-utils/render-route';
import '..';

describe( '/me/notifications/sites', () => {
	beforeEach( () => {
		mockUserSettings();
	} );

	test( 'renders', async () => {
		renderRoute( '/me/notifications/sites' );

		expect( await screen.findByRole( 'heading', { name: 'Sites' } ) ).toBeVisible();
	} );
} );
