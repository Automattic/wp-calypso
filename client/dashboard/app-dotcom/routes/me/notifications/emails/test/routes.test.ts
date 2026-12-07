/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import nock from 'nock';
import { mockUserSettings, renderRoute } from '../../../../test-utils/render-route';
import '../../../../../../me/notifications-emails';

describe( '/me/notifications/emails', () => {
	beforeEach( () => {
		mockUserSettings();
		nock( 'https://public-api.wordpress.com' )
			.get( '/rest/v1.2/read/teams' )
			.query( true )
			.reply( 200, { number: 0, teams: [] } );
	} );

	test( 'renders', async () => {
		await renderRoute( '/me/notifications/emails' );

		expect( await screen.findByRole( 'heading', { name: 'Emails' } ) ).toBeVisible();
	} );
} );
