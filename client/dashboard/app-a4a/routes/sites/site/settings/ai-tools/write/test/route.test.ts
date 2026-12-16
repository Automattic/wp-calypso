/**
 * @vitest-environment jsdom
 */

import config from '@automattic/calypso-config';
import { screen } from '@testing-library/react';
import nock from 'nock';
import {
	mockAgencySite,
	mockSite,
	mockSiteSettings,
	mockTeams,
	renderRoute,
	testSite,
} from '../../../../../../../../test-utils/render-route';
import '../../../../../../../../app-dotcom/routes/sites/site/settings/ai-tools/write';
import '../../../../../../../../agency/sites/site';
import '../../../../../../../../agency/layout';

describe( '/sites/$siteSlug/settings/ai-tools/write', () => {
	afterEach( () => {
		config.disable( 'wordpress-ai-tools' );
	} );

	test( 'renders', async () => {
		config.enable( 'wordpress-ai-tools' );
		mockSite();
		mockAgencySite();
		mockSiteSettings();
		mockTeams();
		nock( 'https://public-api.wordpress.com' )
			.get( `/rest/v1.1/sites/${ testSite.ID }/big-sky-plugin` )
			.query( true )
			.reply( 200, {} );

		renderRoute( `/sites/${ testSite.slug }/settings/ai-tools/write`, { app: 'a4a' } );

		expect( await screen.findByRole( 'heading', { name: 'Write' } ) ).toBeVisible();
	} );
} );
