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
import '../layout';
import '../../layout';
import type { Site } from '@automattic/api-core';

describe( '/sites/$siteSlug/backups', () => {
	beforeEach( () => {
		mockPreferences();
		mockSiteSettings();
		nock( 'https://public-api.wordpress.com' )
			.persist()
			.get( `/wpcom/v2/sites/${ testSite.ID }/rewind/backups` )
			.query( true )
			.reply( 200, [] );
		nock( 'https://public-api.wordpress.com' )
			.persist()
			.get( `/wpcom/v2/sites/${ testSite.ID }/activity/rewindable` )
			.query( true )
			.reply( 200, { current: { orderedItems: [] } } );
		nock( 'https://public-api.wordpress.com' )
			.persist()
			.get( `/wpcom/v2/sites/${ testSite.ID }/activity/rewindable/count/group` )
			.query( true )
			.reply( 200, { groups: {} } );
		nock( 'https://public-api.wordpress.com' )
			.get( `/wpcom/v3/sites/${ testSite.ID }/rewind/backups` )
			.query( true )
			.reply( 200, { backups: [], totalPages: 1 } );
		mockSite( {
			...testSite,
			plan: { features: { active: [ HostingFeatures.BACKUPS_SELF_SERVE ] } },
		} as unknown as Site );
	} );

	test( 'renders', async () => {
		renderRoute( `/sites/${ testSite.slug }/backups` );

		expect( await screen.findByRole( 'heading', { name: 'Backups' } ) ).toBeVisible();
	} );

	test( 'reads a date range in milliseconds, as in older shared links', async () => {
		const { router } = renderRoute(
			`/sites/${ testSite.slug }/backups?from=1729987200000&to=1730159999000`
		);

		expect( await screen.findByRole( 'heading', { name: 'Backups' } ) ).toBeVisible();
		expect( router.state.location.search ).toMatchObject( { from: 1729987200, to: 1730159999 } );
	} );
} );
