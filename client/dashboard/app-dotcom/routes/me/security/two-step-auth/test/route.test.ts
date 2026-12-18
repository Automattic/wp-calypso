/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import {
	mockSmsCountryCodes,
	mockUserSettings,
	renderRoute,
} from '../../../../../../test-utils/render-route';
import '..';

describe( '/me/security/two-step-auth', () => {
	beforeEach( () => {
		mockUserSettings();
		mockSmsCountryCodes();
	} );

	test( 'renders', async () => {
		renderRoute( '/me/security/two-step-auth' );

		expect(
			await screen.findByRole( 'heading', { name: 'Two-step authentication' } )
		).toBeVisible();
	} );
} );
