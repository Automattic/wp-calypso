/**
 * @vitest-environment jsdom
 */

import { HostingFeatures } from '@automattic/api-core';
import { screen } from '@testing-library/react';
import nock from 'nock';
import {
	mockPreferences,
	mockSite,
	mockSiteSettings,
	renderRoute,
	testSite,
} from '../../../../../../../test-utils/render-route';
import '..';
import '../../layout';
import '../../../layout';
import type { Site } from '@automattic/api-core';

describe( '/sites/$siteSlug/performance/frontend', () => {
	beforeEach( () => {
		mockPreferences();
		mockSiteSettings();
		nock( 'https://public-api.wordpress.com' )
			.get( `/wpcom/v2/sites/${ testSite.ID }/site-profiler/pages` )
			.query( true )
			.reply( 200, [] );
	} );

	test( 'renders', async () => {
		mockSite( {
			...testSite,
			plan: { features: { active: [ HostingFeatures.PERFORMANCE ] } },
		} as unknown as Site );

		renderRoute( `/sites/${ testSite.slug }/performance/frontend` );

		expect( await screen.findByRole( 'heading', { name: 'Performance' } ) ).toBeVisible();
	} );
} );
