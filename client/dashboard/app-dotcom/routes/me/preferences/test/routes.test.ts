/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import { mockPreferences, mockUserSettings, renderRoute } from '../../../test-utils/render-route';
import '../../../../../me/preferences';

describe( '/me/preferences', () => {
	beforeEach( () => {
		mockPreferences();
		mockUserSettings();
	} );

	test( 'renders', async () => {
		await renderRoute( '/me/preferences' );

		expect( await screen.findByRole( 'heading', { name: 'Preferences' } ) ).toBeVisible();
	} );
} );
