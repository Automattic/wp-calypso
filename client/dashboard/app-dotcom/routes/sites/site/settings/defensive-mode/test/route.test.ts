/**
 * @vitest-environment jsdom
 */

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
import '../../../layout';
import type { Site } from '@automattic/api-core';

describe( '/sites/$siteSlug/settings/defensive-mode', () => {
	beforeEach( () => {
		mockPreferences();
	} );

	test( 'renders', async () => {
		mockSiteSettings();
		mockSite();

		renderRoute( `/sites/${ testSite.slug }/settings/defensive-mode` );

		expect( await screen.findByRole( 'heading', { name: 'Defensive mode' } ) ).toBeVisible();
	} );

	test.each( [
		[ 'time zone', { timezone_string: 'Asia/Kathmandu', gmt_offset: 5.75 } ],
		[ 'UTC offset', { timezone_string: '', gmt_offset: 5.75 } ],
	] )( 'shows the end time in the site %s', async ( _, settings ) => {
		mockSite( { ...testSite, plan: { features: { active: [ 'sftp' ] } } } as unknown as Site );
		nock( 'https://public-api.wordpress.com' )
			.persist()
			.get( `/rest/v1.4/sites/${ testSite.ID }/settings` )
			.query( true )
			.reply( 200, { settings } );
		nock( 'https://public-api.wordpress.com' )
			.get( `/wpcom/v2/sites/${ testSite.ID }/hosting/geo-affinity` )
			.query( true )
			.reply( 200, JSON.stringify( 'bur' ), { 'Content-Type': 'application/json' } );
		nock( 'https://public-api.wordpress.com' )
			.persist()
			.get( `/wpcom/v2/sites/${ testSite.ID }/hosting/edge-cache/defensive-mode` )
			.query( true )
			.reply( 200, {
				enabled: true,
				enabled_by_a11n: false,
				enabled_until: Date.UTC( 2026, 0, 15, 9, 0 ) / 1000,
			} );

		renderRoute( `/sites/${ testSite.slug }/settings/defensive-mode` );

		expect(
			await screen.findByText(
				'This will be automatically disabled on January 15, 2026 at 2:45 PM.'
			)
		).toBeVisible();
	} );
} );
