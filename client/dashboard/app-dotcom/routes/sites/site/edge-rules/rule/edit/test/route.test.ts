/**
 * @vitest-environment jsdom
 */

import { HostingFeatures } from '@automattic/api-core';
import config from '@automattic/calypso-config';
import { screen } from '@testing-library/react';
import nock from 'nock';
import { mockSite, renderRoute, testSite } from '../../../../../../../../test-utils/render-route';
import '..';
import '../../../../layout';
import type { Site } from '@automattic/api-core';

describe( '/sites/$siteSlug/edge-rules/$ruleId/edit', () => {
	beforeEach( () => {
		config.enable( 'hosting/edge-rules' );
		mockSite( {
			...testSite,
			plan: { features: { active: [ HostingFeatures.EDGE_RULES ] } },
		} as unknown as Site );
		nock( 'https://public-api.wordpress.com' )
			.get( `/wpcom/v2/sites/${ testSite.ID }/hosting/edge-rules/catalog` )
			.query( true )
			.reply( 200, { catalog: [], matchers: null } );
		nock( 'https://public-api.wordpress.com' )
			.get( `/wpcom/v2/sites/${ testSite.ID }/hosting/edge-rules` )
			.query( true )
			.reply( 200, { rules: [], quota: null } );
	} );

	afterEach( () => {
		config.disable( 'hosting/edge-rules' );
	} );

	test( 'renders', async () => {
		renderRoute( `/sites/${ testSite.slug }/edge-rules/21/edit` );

		expect( await screen.findByRole( 'heading', { name: 'Edit edge rule' } ) ).toBeVisible();
	} );
} );
