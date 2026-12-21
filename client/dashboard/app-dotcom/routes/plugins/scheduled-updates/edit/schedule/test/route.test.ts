/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import nock from 'nock';
import { mockSites, renderRoute } from '../../../../../../../test-utils/render-route';
import '..';

describe( '/plugins/scheduled-updates/edit/$scheduleId', () => {
	beforeEach( () => {
		mockSites( [] );
		nock( 'https://public-api.wordpress.com' )
			.get( '/wpcom/v2/hosting/update-schedules' )
			.query( true )
			.reply( 200, {} );
	} );

	test( 'renders', async () => {
		renderRoute( '/plugins/scheduled-updates/edit/1' );

		expect( await screen.findByRole( 'heading', { name: 'Edit schedule' } ) ).toBeVisible();
	} );
} );
