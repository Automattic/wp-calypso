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
} from '../../../../../../../../test-utils/render-route';
import '../../../../../../../../agency/sites/site/backup-download';
import '../../../../../../../../agency/sites/site/backups';
import '../../../../../../../../agency/sites/site';
import '../../../../../../../../agency/layout';

describe( '/sites/$siteSlug/backups/$rewindId/download', () => {
	test( 'renders', async () => {
		mockSite();
		mockAgencySite( { ...testAgencySite, has_backup: true } );
		mockSiteSettings();
		nock( 'https://public-api.wordpress.com' )
			.get( `/wpcom/v2/sites/${ testSite.ID }/rewind/backups` )
			.query( true )
			.reply( 200, [] );

		renderRoute( `/sites/${ testSite.slug }/backups/123/download`, { app: 'a4a' } );

		expect( await screen.findByRole( 'heading', { name: 'Download backup' } ) ).toBeVisible();
	} );
} );
