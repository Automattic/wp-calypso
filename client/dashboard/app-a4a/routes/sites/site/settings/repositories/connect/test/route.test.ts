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
} from '../../../../../../../../test-utils/render-route';
import '../../../../../../../../app-dotcom/routes/sites/site/settings/repositories/connect';
import '../../../../../../../../agency/sites/site';
import '../../../../../../../../agency/layout';

describe( '/sites/$siteSlug/settings/repositories/connect', () => {
	test( 'renders', async () => {
		mockSite();
		mockAgencySite();
		mockSiteSettings();
		nock( 'https://public-api.wordpress.com' )
			.persist()
			.get( '/wpcom/v2/hosting/github/installations' )
			.query( true )
			.reply( 200, [] );
		nock( 'https://public-api.wordpress.com' )
			.get( `/wpcom/v2/sites/${ testSite.ID }/hosting/code-deployments` )
			.query( true )
			.reply( 200, [] );

		renderRoute( `/sites/${ testSite.slug }/settings/repositories/connect`, { app: 'a4a' } );

		expect( await screen.findByRole( 'heading', { name: 'Connect Repository' } ) ).toBeVisible();
	} );
} );
