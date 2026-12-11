/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import {
	mockPreferences,
	mockSites,
	mockUserSettings,
	renderRoute,
} from '../../../../../../test-utils/render-route';
import '..';

describe( '/me/preferences/defaults', () => {
	beforeEach( () => {
		mockPreferences();
		mockUserSettings();
		mockSites();
	} );

	test( 'renders', async () => {
		renderRoute( '/me/preferences/defaults' );

		expect( await screen.findByRole( 'heading', { name: 'Account defaults' } ) ).toBeVisible();
	} );
} );
