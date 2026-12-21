/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import {
	mockSmsCountryCodes,
	mockUserSettings,
	renderRoute,
} from '../../../../../../../test-utils/render-route';
import '..';

describe( '/me/security/two-step-auth/sms', () => {
	beforeEach( () => {
		mockUserSettings();
		mockSmsCountryCodes();
	} );

	test( 'renders', async () => {
		renderRoute( '/me/security/two-step-auth/sms' );

		expect( await screen.findByRole( 'heading', { name: 'Set up using SMS' } ) ).toBeVisible();
	} );
} );
