/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import nock from 'nock';
import { mockPreferences, renderRoute } from '../../../test-utils/render-route';
import '../../../../../plugins/manage';

describe( '/plugins/manage', () => {
	beforeEach( () => {
		mockPreferences();
		nock( 'https://public-api.wordpress.com' )
			.get( '/rest/v1.2/me/sites' )
			.query( true )
			.reply( 200, { sites: [] } );
		nock( 'https://public-api.wordpress.com' )
			.get( '/rest/v1.1/me/sites/plugins' )
			.query( true )
			.reply( 200, { sites: {} } );
	} );

	test( 'renders', async () => {
		await renderRoute( '/plugins/manage' );

		expect( await screen.findByRole( 'heading', { name: 'Manage plugins' } ) ).toBeVisible();
	} );
} );
