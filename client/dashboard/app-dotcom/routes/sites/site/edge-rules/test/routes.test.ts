/**
 * @vitest-environment jsdom
 */

import { HostingFeatures } from '@automattic/api-core';
import config from '@automattic/calypso-config';
import { screen } from '@testing-library/react';
import {
	mockPreferences,
	mockSite,
	renderRoute,
	testSite,
} from '../../../../test-utils/render-route';
import '..';
import '../../layout';
import type { Site } from '@automattic/api-core';

describe( '/sites/$siteSlug/edge-rules', () => {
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

		await renderRoute( `/sites/${ testSite.slug }/edge-rules` );

		expect(
			await screen.findByRole( 'heading', {
				name: 'Edge rules (unreleased, not enabled in production)',
			} )
		).toBeVisible();
	} );
} );
