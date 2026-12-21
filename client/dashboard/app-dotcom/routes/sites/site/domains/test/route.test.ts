/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import nock from 'nock';
import {
	defaultUser,
	mockPurchases,
	mockSite,
	renderRoute,
	testSite,
} from '../../../../../../test-utils/render-route';
import '..';
import '../../layout';
import type { User } from '@automattic/api-core';

const user: User = { ...defaultUser, meta: { links: {}, data: { flags: { active_flags: [] } } } };

describe( '/sites/$siteSlug/domains', () => {
	beforeEach( () => {
		mockSite();
		nock( 'https://public-api.wordpress.com' )
			.get( `/rest/v1.1/sites/${ testSite.ID }/domains/redirect` )
			.query( true )
			.reply( 200, {} );
		nock( 'https://public-api.wordpress.com' )
			.persist()
			.get( '/wpcom/v2/domains/bulk-actions' )
			.query( true )
			.reply( 200, {} );
		mockPurchases();
	} );

	test( 'renders', async () => {
		renderRoute( `/sites/${ testSite.slug }/domains`, { user } );

		expect( await screen.findByRole( 'heading', { name: 'Domains' } ) ).toBeVisible();
	} );
} );
