/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import {
	mockPreferences,
	mockUserSettings,
	renderRoute,
} from '../../../../test-utils/render-route';
import '../../../../../../me/reader';

describe( '/me/preferences/reader', () => {
	beforeEach( () => {
		mockPreferences();
		mockUserSettings();
	} );

	test( 'renders', async () => {
		await renderRoute( '/me/preferences/reader' );

		expect( await screen.findByRole( 'heading', { name: 'Reader' } ) ).toBeVisible();
	} );
} );
