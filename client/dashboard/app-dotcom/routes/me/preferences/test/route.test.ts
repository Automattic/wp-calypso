/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import nock from 'nock';
import {
	mockPreferences,
	mockUserSettings,
	renderRoute,
} from '../../../../../test-utils/render-route';
import '..';

describe( '/me/preferences', () => {
	beforeEach( () => {
		mockPreferences();
		mockUserSettings();
		nock( 'https://public-api.wordpress.com' )
			.get( '/rest/v1.2/read/teams' )
			.query( true )
			.reply( 200, { number: 0, teams: [] } );
		nock( 'https://public-api.wordpress.com' )
			.get( '/wpcom/v2/me/blocks/sites' )
			.query( true )
			.reply( 200, { sites: [] } );
	} );

	test( 'renders', async () => {
		renderRoute( '/me/preferences' );

		expect( await screen.findByRole( 'heading', { name: 'Preferences' } ) ).toBeVisible();
	} );
} );
