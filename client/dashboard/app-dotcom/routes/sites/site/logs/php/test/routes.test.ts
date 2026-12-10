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

describe( '/sites/$siteSlug/logs/php', () => {
	beforeEach( () => {
		mockPreferences();
		mockSiteSettings();
		nock( 'https://public-api.wordpress.com' )
			.get( `/wpcom/v2/sites/${ testSite.ID }/hosting/error-logs` )
			.query( true )
			.reply( 200, { data: { total_results: 0, logs: [], scroll_id: null } } );
	} );

	test( 'renders', async () => {
		mockSite( {
			...testSite,
			plan: { features: { active: [ HostingFeatures.LOGS ] } },
		} as unknown as Site );

		renderRoute( `/sites/${ testSite.slug }/logs/php` );

		expect( await screen.findByRole( 'heading', { name: 'PHP errors' } ) ).toBeVisible();
	} );
} );
