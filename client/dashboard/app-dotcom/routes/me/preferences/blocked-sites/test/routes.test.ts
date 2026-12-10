/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import nock from 'nock';
import { mockUserSettings, renderRoute } from '../../../../../../test-utils/render-route';
import '..';

describe( '/me/preferences/blocked-sites', () => {
	beforeEach( () => {
		mockUserSettings();
		nock( 'https://public-api.wordpress.com' )
			.get( '/wpcom/v2/me/blocks/sites' )
			.query( true )
			.reply( 200, { sites: [] } );
	} );

	test( 'renders', async () => {
		renderRoute( '/me/preferences/blocked-sites' );

		expect( await screen.findByRole( 'heading', { name: 'Blocked sites' } ) ).toBeVisible();
	} );
} );
