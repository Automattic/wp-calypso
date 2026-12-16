/**
 * @vitest-environment jsdom
 */

import { HostingFeatures } from '@automattic/api-core';
import config from '@automattic/calypso-config';
import { screen } from '@testing-library/react';
import nock from 'nock';
import {
	mockAgencySite,
	mockSite,
	renderRoute,
	testSite,
} from '../../../../../../../test-utils/render-route';
import '../../../../../../../app-dotcom/routes/sites/site/edge-rules/add';
import '../../../../../../../agency/sites/site';
import '../../../../../../../agency/layout';
import type { Site } from '@automattic/api-core';

describe( '/sites/$siteSlug/edge-rules/add', () => {
	afterEach( () => {
		config.disable( 'hosting/edge-rules' );
	} );

	test( 'renders', async () => {
		config.enable( 'hosting/edge-rules' );
		mockSite( {
			...testSite,
			plan: { features: { active: [ HostingFeatures.EDGE_RULES ] } },
		} as unknown as Site );
		mockAgencySite();
		nock( 'https://public-api.wordpress.com' )
			.get( `/wpcom/v2/sites/${ testSite.ID }/hosting/edge-rules/catalog` )
			.query( true )
			.reply( 200, { catalog: [] } );
		nock( 'https://public-api.wordpress.com' )
			.get( `/rest/v1.2/sites/${ testSite.ID }/domains` )
			.query( true )
			.reply( 200, {} );
		nock( 'https://public-api.wordpress.com' )
			.get( `/wpcom/v2/sites/${ testSite.ID }/hosting/edge-cache/active` )
			.query( true )
			.reply( 200, true );

		renderRoute( `/sites/${ testSite.slug }/edge-rules/add`, { app: 'a4a' } );

		expect( await screen.findByRole( 'heading', { name: 'Add edge rule' } ) ).toBeVisible();
	} );
} );
