/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import nock from 'nock';
import {
	mockAgencySite,
	mockSite,
	mockSiteSettings,
	renderRoute,
	testAgencySite,
	testSite,
} from '../../../../../../../test-utils/render-route';
import '../../../../../../../agency/sites/site/backups-list-page';
import '../../../../../../../agency/sites/site/backups';
import '../../../../../../../agency/sites/site';
import '../../../../../../../agency/layout';

describe( '/sites/$siteSlug/backups/$rewindId', () => {
	test( 'renders', async () => {
		mockSite();
		mockAgencySite( { ...testAgencySite, has_backup: true } );
		mockSiteSettings();
		nock( 'https://public-api.wordpress.com' )
			.persist()
			.get( `/wpcom/v2/sites/${ testSite.ID }/rewind/backups` )
			.query( true )
			.reply( 200, [] );
		nock( 'https://public-api.wordpress.com' )
			.get( `/wpcom/v2/sites/${ testSite.ID }/activity/rewindable` )
			.query( true )
			.reply( 200, {} );
		nock( 'https://public-api.wordpress.com' )
			.get( `/wpcom/v2/sites/${ testSite.ID }/activity/rewindable/count/group` )
			.query( true )
			.reply( 200, {} );
		nock( 'https://public-api.wordpress.com' )
			.get( `/wpcom/v3/sites/${ testSite.ID }/rewind/backups` )
			.query( true )
			.reply( 200, {} );

		renderRoute( `/sites/${ testSite.slug }/backups/123`, { app: 'a4a' } );

		expect( await screen.findByRole( 'heading', { name: 'Backups' } ) ).toBeVisible();
	} );
} );
