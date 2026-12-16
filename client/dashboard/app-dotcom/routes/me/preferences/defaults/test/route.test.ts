/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import {
	mockSites,
	mockUserSettings,
	renderRoute,
} from '../../../../../../test-utils/render-route';
import '..';

describe( '/me/preferences/defaults', () => {
	beforeEach( () => {
		mockUserSettings();
		mockSites();
	} );

	test( 'renders', async () => {
		renderRoute( '/me/preferences/defaults' );

		expect( await screen.findByRole( 'heading', { name: 'Account defaults' } ) ).toBeVisible();
	} );
} );
