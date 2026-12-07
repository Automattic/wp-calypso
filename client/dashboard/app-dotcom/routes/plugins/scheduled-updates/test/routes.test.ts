/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import nock from 'nock';
import { mockPreferences, renderRoute } from '../../../test-utils/render-route';
import '../../../../../plugins/scheduled-updates';

describe( '/plugins/scheduled-updates', () => {
	beforeEach( () => {
		mockPreferences();
		nock( 'https://public-api.wordpress.com' )
			.get( '/wpcom/v2/hosting/update-schedules' )
			.query( true )
			.reply( 200, {} );
		nock( 'https://public-api.wordpress.com' )
			.get( '/rest/v1.2/me/sites' )
			.query( true )
			.reply( 200, { sites: [] } );
	} );

	test( 'renders', async () => {
		await renderRoute( '/plugins/scheduled-updates' );

		expect( await screen.findByRole( 'heading', { name: 'Scheduled updates' } ) ).toBeVisible();
	} );
} );
