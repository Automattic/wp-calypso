/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import {
	mockPreferences,
	mockUserSettings,
	renderRoute,
} from '../../../../test-utils/render-route';
import '../../../../../../me/preferences-defaults';

describe( '/me/preferences/defaults', () => {
	beforeEach( () => {
		mockPreferences();
		mockUserSettings();
	} );

	test( 'renders', async () => {
		await renderRoute( '/me/preferences/defaults' );

		expect( await screen.findByRole( 'heading', { name: 'Account defaults' } ) ).toBeVisible();
	} );
} );
