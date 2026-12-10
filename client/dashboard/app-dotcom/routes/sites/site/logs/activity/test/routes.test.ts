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
import '../..';
import '../../../layout';
import type { Site } from '@automattic/api-core';

describe( '/sites/$siteSlug/logs/activity', () => {
	beforeEach( () => {
		mockPreferences();
		mockSiteSettings();
		nock( 'https://public-api.wordpress.com' )
			.get( `/wpcom/v2/sites/${ testSite.ID }/activity/count/group` )
			.query( true )
			.reply( 200, { groups: {} } );
		nock( 'https://public-api.wordpress.com' )
			.persist()
			.get( `/wpcom/v2/sites/${ testSite.ID }/activity` )
			.query( true )
			.reply( 200, { current: { orderedItems: [] } } );
	} );

	test( 'renders', async () => {
		mockSite( {
			...testSite,
			plan: { features: { active: [ HostingFeatures.ACTIVITY_LOG ] } },
		} as unknown as Site );

		renderRoute( `/sites/${ testSite.slug }/logs/activity` );

		expect( await screen.findByRole( 'heading', { name: 'Activity' } ) ).toBeVisible();
	} );
} );
