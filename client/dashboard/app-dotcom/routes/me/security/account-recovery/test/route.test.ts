/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import nock from 'nock';
import {
	mockSmsCountryCodes,
	mockUserSettings,
	renderRoute,
} from '../../../../../../test-utils/render-route';
import '..';

describe( '/me/security/account-recovery', () => {
	beforeEach( () => {
		mockUserSettings();
		nock( 'https://public-api.wordpress.com' )
			.get( '/rest/v1.1/me/account-recovery' )
			.query( true )
			.reply( 200, {} );
		mockSmsCountryCodes();
	} );

	test( 'renders', async () => {
		renderRoute( '/me/security/account-recovery' );

		expect( await screen.findByRole( 'heading', { name: 'Account recovery' } ) ).toBeVisible();
	} );
} );
