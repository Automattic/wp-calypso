/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import nock from 'nock';
import { mockPreferences, renderRoute } from '../../../../../../test-utils/render-route';
import '..';

describe( '/plugins/scheduled-updates/new', () => {
	beforeEach( () => {
		mockPreferences();
		nock( 'https://public-api.wordpress.com' )
			.persist()
			.get( '/rest/v1.2/me/sites' )
			.query( true )
			.reply( 200, { sites: [] } );
		nock( 'https://public-api.wordpress.com' )
			.get( '/wpcom/v2/hosting/update-schedules' )
			.query( true )
			.reply( 200, { sites: {} } );
	} );

	test( 'renders', async () => {
		renderRoute( '/plugins/scheduled-updates/new' );

		expect( await screen.findByRole( 'heading', { name: 'New schedule' } ) ).toBeVisible();
	} );
} );
