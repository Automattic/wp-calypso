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
} from '../../../../../../test-utils/render-route';
import '../../../../../../app-dotcom/routes/sites/site/edge-rules';
import '../../../../../../agency/sites/site';
import '../../../../../../agency/layout';
import type { Site } from '@automattic/api-core';

describe( '/sites/$siteSlug/edge-rules', () => {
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
			.persist()
			.get( `/wpcom/v2/sites/${ testSite.ID }/hosting/edge-rules` )
			.query( true )
			.reply( 200, { rules: [] } );

		renderRoute( `/sites/${ testSite.slug }/edge-rules`, { app: 'a4a' } );

		expect(
			await screen.findByRole( 'heading', {
				name: 'Edge rules (unreleased, not enabled in production)',
			} )
		).toBeVisible();
	} );
} );
