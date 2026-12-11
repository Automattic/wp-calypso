/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import nock from 'nock';
import { mockUserSettings, renderRoute } from '../../../../../test-utils/render-route';
import '..';

describe( '/me/account', () => {
	beforeEach( () => {
		mockUserSettings();
		nock( 'https://public-api.wordpress.com' )
			.get( '/rest/v1.2/read/teams' )
			.query( true )
			.reply( 200, { number: 0, teams: [] } );
		nock( 'https://public-api.wordpress.com' )
			.get( '/rest/v1.1/me/account-recovery' )
			.query( true )
			.reply( 200, { email: '', email_validated: false, phone: null, phone_validated: false } );
	} );

	test( 'renders', async () => {
		renderRoute( '/me/account' );

		expect( await screen.findByRole( 'heading', { name: 'Account' } ) ).toBeVisible();
	} );
} );
