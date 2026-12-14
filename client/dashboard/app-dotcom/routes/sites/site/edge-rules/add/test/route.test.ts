/**
 * @vitest-environment jsdom
 */

import { HostingFeatures } from '@automattic/api-core';
import config from '@automattic/calypso-config';
import { screen } from '@testing-library/react';
import nock from 'nock';
import {
	mockPreferences,
	mockSite,
	renderRoute,
	testSite,
} from '../../../../../../../test-utils/render-route';
import '..';
import '../../../layout';
import type { Site } from '@automattic/api-core';

describe( '/sites/$siteSlug/edge-rules/add', () => {
	beforeEach( () => {
		config.enable( 'hosting/edge-rules' );
		mockPreferences();
	} );

	afterEach( () => {
		config.disable( 'hosting/edge-rules' );
	} );

	test( 'renders', async () => {
		mockSite( {
			...testSite,
			plan: { features: { active: [ HostingFeatures.EDGE_RULES ] } },
		} as unknown as Site );
		const api = nock( 'https://public-api.wordpress.com' );
		api
			.get( `/wpcom/v2/sites/${ testSite.ID }/hosting/edge-rules/catalog` )
			.query( true )
			.reply( 200, { catalog: [], matchers: null } );
		api
			.get( `/rest/v1.2/sites/${ testSite.ID }/domains` )
			.query( true )
			.reply( 200, { domains: [] } );
		api
			.get( `/wpcom/v2/sites/${ testSite.ID }/hosting/edge-cache/active` )
			.query( true )
			.reply( 200, true );

		nock( 'https://public-api.wordpress.com' )
			.get( `/rest/v1.2/sites/${ testSite.ID }/domains` )
			.query( true )
			.reply( 200, { domains: [] } );
		nock( 'https://public-api.wordpress.com' )
			.get( `/wpcom/v2/sites/${ testSite.ID }/hosting/edge-cache/active` )
			.reply( 200, false );

		renderRoute( `/sites/${ testSite.slug }/edge-rules/add` );

		expect( await screen.findByRole( 'heading', { name: 'Add edge rule' } ) ).toBeVisible();
	} );
} );
