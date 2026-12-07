/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import nock from 'nock';
import { mockPreferences, renderRoute, testSite } from '../../../../test-utils/render-route';
import '../../../../../../plugins/manage';

describe( '/plugins/manage/$pluginId', () => {
	beforeEach( () => {
		mockPreferences();
		nock( 'https://public-api.wordpress.com' )
			.persist()
			.get( '/rest/v1.2/me/sites' )
			.query( true )
			.reply( 200, {
				sites: [ { ...testSite, capabilities: { update_plugins: true } } ],
			} );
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
	} );

	test( 'renders', async () => {
		await renderRoute( '/plugins/manage/zeta' );

		expect( await screen.findByRole( 'heading', { name: 'Zeta Plugin' } ) ).toBeVisible();
	} );
} );
