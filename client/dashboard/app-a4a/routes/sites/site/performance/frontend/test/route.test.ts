/**
 * @vitest-environment jsdom
 */

import { HostingFeatures } from '@automattic/api-core';
import { screen } from '@testing-library/react';
import nock from 'nock';
import {
	mockAgencySite,
	mockSite,
	renderRoute,
	testSite,
} from '../../../../../../../test-utils/render-route';
import '../../../../../../../app-dotcom/routes/sites/site/performance/frontend';
import '../../../../../../../app-dotcom/routes/sites/site/performance/layout';
import '../../../../../../../agency/sites/site';
import '../../../../../../../agency/layout';
import type { Site } from '@automattic/api-core';

describe( '/sites/$siteSlug/performance/frontend', () => {
	test( 'renders', async () => {
		mockSite( {
			...testSite,
			plan: { features: { active: [ HostingFeatures.PERFORMANCE ] } },
		} as unknown as Site );
		mockAgencySite();
		nock( 'https://public-api.wordpress.com' )
			.get( `/wpcom/v2/sites/${ testSite.ID }/site-profiler/pages` )
			.query( true )
			.reply( 200, [] );

		renderRoute( `/sites/${ testSite.slug }/performance/frontend`, { app: 'a4a' } );

		expect( await screen.findByRole( 'heading', { name: 'Performance' } ) ).toBeVisible();
	} );
} );
