/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import nock from 'nock';
import { mockPreferences, renderRoute } from '../../../../../test-utils/render-route';
import '../../../../../../../plugins/scheduled-updates/edit';

describe( '/plugins/scheduled-updates/edit/$scheduleId', () => {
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
			.reply( 200, {} );
	} );

	test( 'renders', async () => {
		await renderRoute( '/plugins/scheduled-updates/edit/1' );

		expect( await screen.findByRole( 'heading', { name: 'Edit schedule' } ) ).toBeVisible();
	} );
} );
