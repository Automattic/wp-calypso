/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import nock from 'nock';
import {
	mockSmsCountryCodes,
	mockUserSettings,
	renderRoute,
} from '../../../../../../../test-utils/render-route';
import '..';

describe( '/me/security/two-step-auth/app', () => {
	beforeEach( () => {
		mockUserSettings();
		mockSmsCountryCodes();
		nock( 'https://public-api.wordpress.com' )
			.get( '/rest/v1.1/me/two-step/app-auth-setup' )
			.query( true )
			.reply( 200, {} );
	} );

	test( 'renders', async () => {
		renderRoute( '/me/security/two-step-auth/app' );

		expect( await screen.findByRole( 'heading', { name: 'Set up using an app' } ) ).toBeVisible();
	} );
} );
