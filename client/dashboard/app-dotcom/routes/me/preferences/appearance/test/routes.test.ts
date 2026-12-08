/**
 * @vitest-environment jsdom
 */

import config from '@automattic/calypso-config';
import { screen } from '@testing-library/react';
import {
	mockPreferences,
	mockUserSettings,
	renderRoute,
} from '../../../../test-utils/render-route';
import '../../../../../../me/appearance';

describe( '/me/preferences/appearance', () => {
	beforeEach( () => {
		config.enable( 'dashboard/dark-mode-rollout' );
		mockPreferences();
		mockUserSettings();
	} );

	afterEach( () => {
		config.disable( 'dashboard/dark-mode-rollout' );
	} );

	test( 'renders', async () => {
		await renderRoute( '/me/preferences/appearance' );

		expect( await screen.findByRole( 'heading', { name: 'Appearance' } ) ).toBeVisible();
	} );
} );
