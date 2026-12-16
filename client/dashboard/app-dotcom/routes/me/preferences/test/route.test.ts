/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import nock from 'nock';
import { mockTeams, mockUserSettings, renderRoute } from '../../../../../test-utils/render-route';
import '..';

describe( '/me/preferences', () => {
	beforeEach( () => {
		mockUserSettings();
		mockTeams();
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
