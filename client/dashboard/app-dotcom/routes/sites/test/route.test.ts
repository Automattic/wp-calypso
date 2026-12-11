/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import nock from 'nock';
import { mockPreferences, mockSite, renderRoute } from '../../../../test-utils/render-route';
import '..';
import type { Site, User } from '@automattic/api-core';

const sites = [
	{
		ID: 1,
		name: 'My First Site',
		slug: 'my-first-site.wordpress.com',
		URL: 'https://my-first-site.wordpress.com',
		site_migration: {},
	} as Site,
	{
		ID: 2,
		name: 'My Second Site',
		slug: 'my-second-site.wordpress.com',
		URL: 'https://my-second-site.wordpress.com',
		site_migration: {},
	} as Site,
];

describe( '/sites', () => {
	beforeEach( () => {
		mockPreferences();
		sites.forEach( ( site ) => mockSite( site ) );
		nock( 'https://public-api.wordpress.com' )
			.get( '/rest/v1.2/read/teams' )
			.query( true )
			.reply( 200, { teams: [] } );
		nock( 'https://public-api.wordpress.com' )
			.get( '/rest/v1.2/upgrades' )
			.query( true )
			.reply( 200, [] );
		nock( 'https://public-api.wordpress.com' )
			.get( '/wpcom/v2/experiments/0.1.0/assignments/calypso' )
			.query( true )
			.reply( 200, { variations: {}, ttl: 3600 } );
	} );

	test( 'renders', async () => {
		nock( 'https://public-api.wordpress.com' )
			.get( '/rest/v1.3/me/sites' )
			.query( true )
			.reply( 200, { sites } );

		renderRoute( '/sites', { user: { site_count: 2 } as User } );

		expect( await screen.findByRole( 'heading', { name: 'Sites' } ) ).toBeVisible();
	} );
} );
