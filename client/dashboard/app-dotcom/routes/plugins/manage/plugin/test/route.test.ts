/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import nock from 'nock';
import {
	mockSite,
	mockSites,
	renderRoute,
	testSite,
} from '../../../../../../test-utils/render-route';
import '../..';
import type { Site } from '@automattic/api-core';

describe( '/plugins/manage/$pluginId', () => {
	beforeEach( () => {
		mockSites( [ { ...testSite, capabilities: { update_plugins: true } } as Site ] );
		mockSite();
		nock( 'https://public-api.wordpress.com' )
			.persist()
			.get( '/rest/v1.1/me/sites/plugins' )
			.query( true )
			.reply( 200, {
				sites: {
					[ testSite.ID ]: [
						{ id: 'alpha/alpha.php', slug: 'alpha', name: 'Alpha Plugin' },
						{ id: 'zeta/zeta.php', slug: 'zeta', name: 'Zeta Plugin' },
					],
				},
			} );
		nock( 'https://public-api.wordpress.com' )
			.get( '/wpcom/v2/marketplace/products' )
			.query( true )
			.reply( 200, { results: {} } );
		nock( 'https://public-api.wordpress.com' )
			.get( '/rest/v1.3/marketplace/search' )
			.query( true )
			.reply( 200, { data: { results: [] } } );
		nock( 'https://public-api.wordpress.com' )
			.get( `/rest/v1.2/sites/${ testSite.ID }/plugins/zeta` )
			.query( true )
			.reply( 200, { id: 'zeta/zeta.php', slug: 'zeta', name: 'Zeta Plugin' } );
		nock( 'https://api.wordpress.org' )
			.get( '/plugins/info/1.2/' )
			.query( true )
			.reply( 200, { name: 'Zeta Plugin', slug: 'zeta' } );
	} );

	test( 'renders', async () => {
		renderRoute( '/plugins/manage/zeta' );

		expect( await screen.findByRole( 'heading', { name: 'Zeta Plugin' } ) ).toBeVisible();
	} );
} );
