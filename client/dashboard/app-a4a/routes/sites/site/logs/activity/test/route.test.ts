/**
 * @vitest-environment jsdom
 */

import { HostingFeatures } from '@automattic/api-core';
import { screen } from '@testing-library/react';
import nock from 'nock';
import {
	mockAgencySite,
	mockSite,
	mockSiteSettings,
	renderRoute,
	testSite,
} from '../../../../../../../test-utils/render-route';
import '../../../../../../../agency/sites/site/activity';
import '../../../../../../../agency/sites/site';
import '../../../../../../../agency/layout';
import type { Site } from '@automattic/api-core';

describe( '/sites/$siteSlug/logs/activity', () => {
	test( 'renders', async () => {
		mockSite( {
			...testSite,
			plan: { features: { active: [ HostingFeatures.ACTIVITY_LOG ] } },
		} as unknown as Site );
		mockAgencySite();
		mockSiteSettings();
		nock( 'https://public-api.wordpress.com' )
			.get( `/wpcom/v2/sites/${ testSite.ID }/activity/count/group` )
			.query( true )
			.reply( 200, {} );
		nock( 'https://public-api.wordpress.com' )
			.get( `/wpcom/v2/sites/${ testSite.ID }/activity` )
			.query( true )
			.reply( 200, {} );

		renderRoute( `/sites/${ testSite.slug }/logs/activity`, { app: 'a4a' } );

		expect( await screen.findByRole( 'heading', { name: 'Activity' } ) ).toBeVisible();
	} );
} );
