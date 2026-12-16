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
	testSite,
} from '../../../../../../../../../test-utils/render-route';
import '../../../../../../../../../app-dotcom/routes/sites/site/settings/crontab/cron/edit';
import '../../../../../../../../../agency/sites/site';
import '../../../../../../../../../agency/layout';

describe( '/sites/$siteSlug/settings/crontab/$cronId/edit', () => {
	test( 'renders', async () => {
		mockSite();
		mockAgencySite();
		mockSiteSettings();
		nock( 'https://public-api.wordpress.com' )
			.get( `/wpcom/v2/sites/${ testSite.ID }/hosting/crontab` )
			.query( true )
			.reply( 200, {
				crontabs: [
					{
						cron_id: 1,
						command: 'wp cron',
					},
				],
			} );

		renderRoute( `/sites/${ testSite.slug }/settings/crontab/1/edit`, { app: 'a4a' } );

		expect( await screen.findByRole( 'heading', { name: 'Edit scheduled job' } ) ).toBeVisible();
	} );
} );
