/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import nock from 'nock';
import {
	mockTeams,
	mockUserSettings,
	renderRoute,
} from '../../../../../../test-utils/render-route';
import '..';

describe( '/me/notifications/emails', () => {
	beforeEach( () => {
		mockUserSettings();
		mockTeams();
		nock( 'https://public-api.wordpress.com:443' )
			.get( '/rest/v1.1/read/email-settings' )
			.reply( 200, { settings: {} } );
	} );

	test( 'renders', async () => {
		renderRoute( '/me/notifications/emails' );

		expect( await screen.findByRole( 'heading', { name: 'Emails' } ) ).toBeVisible();
	} );
} );
