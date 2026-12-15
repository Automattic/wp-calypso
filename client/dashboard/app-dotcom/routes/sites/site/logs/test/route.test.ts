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

describe( '/sites/$siteSlug/logs', () => {
	beforeEach( () => {
		mockPreferences();
		mockSiteSettings();
		mockSite( {
			...testSite,
			plan: { features: { active: [ HostingFeatures.ACTIVITY_LOG ] } },
		} as unknown as Site );
		nock( 'https://public-api.wordpress.com' )
			.persist()
			.get( `/wpcom/v2/sites/${ testSite.ID }/activity/count/group` )
			.query( true )
			.reply( 200, { groups: {} } );
		nock( 'https://public-api.wordpress.com' )
			.persist()
			.get( `/wpcom/v2/sites/${ testSite.ID }/activity` )
			.query( true )
			.reply( 200, { current: { orderedItems: [] } } );
	} );

	test( 'redirects to /logs/activity', async () => {
		const { router } = renderRoute( `/sites/${ testSite.slug }/logs` );

		expect( await screen.findByRole( 'heading', { name: 'Activity' } ) ).toBeVisible();
		expect( router.state.location.pathname ).toBe( `/sites/${ testSite.slug }/logs/activity` );
	} );

	test( 'reads a date range in milliseconds, as in older shared links', async () => {
		const { router } = renderRoute(
			`/sites/${ testSite.slug }/logs/activity?from=1729987200000&to=1730159999000`
		);

		expect( await screen.findByRole( 'heading', { name: 'Activity' } ) ).toBeVisible();
		expect( router.state.location.search ).toMatchObject( { from: 1729987200, to: 1730159999 } );
	} );
} );
