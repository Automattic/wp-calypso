/**
 * @vitest-environment jsdom
 */

import config from '@automattic/calypso-config';
import { screen } from '@testing-library/react';
import { mockUserSettings, renderRoute } from '../../../../../../test-utils/render-route';
import '..';
import '../..';

describe( '/me/preferences/appearance', () => {
	beforeEach( () => {
		config.enable( 'dashboard/dark-mode-rollout' );
	} );

	afterEach( () => {
		config.disable( 'dashboard/dark-mode-rollout' );
	} );

	test( 'renders', async () => {
		mockUserSettings();

		renderRoute( '/me/preferences/appearance' );

		expect( await screen.findByRole( 'heading', { name: 'Appearance' } ) ).toBeVisible();
	} );
} );
