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
	mockTeams,
	renderRoute,
	testSite,
} from '../../../../../../../../test-utils/render-route';
import '../../../../../../../../app-dotcom/routes/sites/site/performance/backend';
import '../../../../../../../../app-dotcom/routes/sites/site/performance/layout';
import '../../../../../../../../agency/sites/site';
import '../../../../../../../../agency/layout';
import type { Site } from '@automattic/api-core';

describe( '/sites/$siteSlug/performance/backend/external-requests', () => {
	afterEach( () => {
		config.disable( 'performance/apm' );
	} );

	test( 'renders', async () => {
		config.enable( 'performance/apm' );
		mockSite( {
			...testSite,
			plan: {
				product_slug: 'business-bundle',
				features: { active: [ HostingFeatures.PERFORMANCE ] },
			},
		} as unknown as Site );
		mockAgencySite();
		mockTeams( [ { slug: 'a8c' } ] );
		nock( 'https://public-api.wordpress.com' )
			.get( `/wpcom/v2/sites/${ testSite.ID }/hosting/apm/aggregate` )
			.query( true )
			.reply( 200, { aggregates: [] } );

		const { router } = renderRoute(
			`/sites/${ testSite.slug }/performance/backend/external-requests`,
			{
				app: 'a4a',
			}
		);

		expect( await screen.findByRole( 'heading', { name: 'Performance' } ) ).toBeVisible();
		expect( router.state.location.pathname ).toBe(
			`/sites/${ testSite.slug }/performance/backend/external-requests`
		);
	} );
} );
