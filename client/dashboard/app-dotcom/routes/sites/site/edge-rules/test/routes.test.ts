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
} from '../../../../../../test-utils/render-route';
import '..';
import '../../layout';
import type { Site } from '@automattic/api-core';

describe( '/sites/$siteSlug/edge-rules', () => {
	beforeEach( () => {
		config.enable( 'hosting/edge-rules' );
		mockPreferences();
		nock( 'https://public-api.wordpress.com' )
			.persist()
			.get( `/wpcom/v2/sites/${ testSite.ID }/hosting/edge-rules` )
			.query( true )
			.reply( 200, { rules: [], quota: null } );
	} );

	afterEach( () => {
		config.disable( 'hosting/edge-rules' );
	} );

	test( 'renders', async () => {
		mockSite( {
			...testSite,
			plan: { features: { active: [ HostingFeatures.EDGE_RULES ] } },
		} as unknown as Site );

		renderRoute( `/sites/${ testSite.slug }/edge-rules` );

		expect(
			await screen.findByRole( 'heading', {
				name: 'Edge rules (unreleased, not enabled in production)',
			} )
		).toBeVisible();
	} );
} );
