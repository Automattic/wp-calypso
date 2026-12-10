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
} from '../../../../../../test-utils/render-route';
import '..';
import '../../layout';
import type { Site } from '@automattic/api-core';

describe( '/sites/$siteSlug/monitoring', () => {
	beforeEach( () => {
		mockPreferences();
		mockSiteSettings();
		nock( 'https://public-api.wordpress.com' )
			.persist()
			.get( `/wpcom/v2/sites/${ testSite.ID }/hosting/metrics` )
			.query( true )
			.reply( 200, { data: { periods: [] } } );
	} );

	test( 'renders', async () => {
		mockSite( {
			...testSite,
			plan: { features: { active: [ HostingFeatures.MONITOR ] } },
		} as unknown as Site );

		renderRoute( `/sites/${ testSite.slug }/monitoring` );

		expect( await screen.findByRole( 'heading', { name: 'Monitoring' } ) ).toBeVisible();
	} );
} );
