/**
 * @vitest-environment jsdom
 */

import config from '@automattic/calypso-config';
import { screen } from '@testing-library/react';
import {
	mockPreferences,
	mockSites,
	mockUserSettings,
	renderRoute,
} from '../../../../../../test-utils/render-route';
import '..';

describe( '/me/preferences/wordpress-labs', () => {
	beforeEach( () => {
		config.enable( 'wordpress-labs' );
		mockPreferences();
		mockUserSettings();
		mockSites();
	} );

	afterEach( () => {
		config.disable( 'wordpress-labs' );
	} );

	test( 'renders', async () => {
		renderRoute( '/me/preferences/wordpress-labs' );

		expect(
			await screen.findByRole( 'heading', { level: 1, name: 'WordPress Labs' } )
		).toBeVisible();
	} );
} );
