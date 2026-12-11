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
} from '../../../../../../../../test-utils/render-route';
import '..';
import '../../../layout';
import '../../../../layout';
import type { Site } from '@automattic/api-core';

describe( '/sites/$siteSlug/backups/$rewindId/restore', () => {
	beforeEach( () => {
		mockPreferences();
		mockSiteSettings();
		nock( 'https://public-api.wordpress.com' )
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
		nock( 'https://public-api.wordpress.com' )
			.post( `/wpcom/v2/sites/${ testSite.ID }/rewind/backup/ls` )
			.query( true )
			.reply( 200, { ok: true, error: '', contents: {} } );
	} );

	test( 'renders', async () => {
		mockSite( {
			...testSite,
			plan: { features: { active: [ HostingFeatures.BACKUPS_SELF_SERVE ] } },
		} as unknown as Site );

		renderRoute( `/sites/${ testSite.slug }/backups/123/restore` );

		expect( await screen.findByRole( 'heading', { name: 'Site restore' } ) ).toBeVisible();
	} );
} );
