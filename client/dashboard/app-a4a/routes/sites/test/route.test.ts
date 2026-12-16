/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import nock from 'nock';
import { mockPendingSites, renderRoute } from '../../../../test-utils/render-route';
import '../../../../agency/sites';
import '../../../../agency/layout';

describe( '/sites', () => {
	test( 'renders', async () => {
		mockPendingSites();
		nock( 'https://public-api.wordpress.com' )
			.get( '/wpcom/v2/jetpack-agency/sites' )
			.query( true )
			.reply( 200, {} );

		renderRoute( '/sites', { app: 'a4a' } );

		expect( await screen.findByRole( 'heading', { name: 'Sites' } ) ).toBeVisible();
	} );
} );
