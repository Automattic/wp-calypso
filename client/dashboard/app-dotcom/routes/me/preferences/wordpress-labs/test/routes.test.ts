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
import '../../../../../../me/wordpress-labs';

describe( '/me/preferences/wordpress-labs', () => {
	beforeEach( () => {
		config.enable( 'wordpress-labs' );
		mockPreferences();
		mockUserSettings();
	} );

	afterEach( () => {
		config.disable( 'wordpress-labs' );
	} );

	test( 'renders', async () => {
		await renderRoute( '/me/preferences/wordpress-labs' );

		expect(
			await screen.findByRole( 'heading', { level: 1, name: 'WordPress Labs' } )
		).toBeVisible();
	} );
} );
