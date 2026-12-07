/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import nock from 'nock';
import { mockPreferences, renderRoute } from '../../test-utils/render-route';
import '../../../../domains';

describe( '/domains', () => {
	beforeEach( () => {
		mockPreferences();
		nock( 'https://public-api.wordpress.com' )
			.get( '/rest/v1.2/all-domains' )
			.query( true )
			.reply( 200, { domains: [] } );
		nock( 'https://public-api.wordpress.com' )
			.persist()
			.get( '/rest/v1.2/me/sites' )
			.query( true )
			.reply( 200, { sites: [] } );
	} );

	test( 'renders', async () => {
		await renderRoute( '/domains' );

		expect( await screen.findByRole( 'heading', { name: 'Domains' } ) ).toBeVisible();
	} );
} );
