/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import nock from 'nock';
import { mockPurchases, mockSites, renderRoute } from '../../../../test-utils/render-route';
import '..';

describe( '/domains', () => {
	beforeEach( () => {
		mockSites( [] );
		mockPurchases();
		nock( 'https://public-api.wordpress.com' )
			.get( '/wpcom/v2/domains/bulk-actions' )
			.query( true )
			.reply( 200, {} );
	} );

	test( 'renders', async () => {
		renderRoute( '/domains' );

		expect( await screen.findByRole( 'heading', { name: 'Domains' } ) ).toBeVisible();
	} );
} );
