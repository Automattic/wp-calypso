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
} from '../../../../../../test-utils/render-route';
import '../../../../../../app-dotcom/routes/sites/site/settings';
import '../../../../../../agency/sites/site';
import '../../../../../../agency/layout';

describe( '/sites/$siteSlug/settings', () => {
	test( 'renders', async () => {
		mockSite();
		mockAgencySite();
		mockSiteSettings();
		nock( 'https://public-api.wordpress.com' )
			.get( `/wpcom/v2/agency/blog/${ testSite.ID }` )
			.query( true )
			.reply( 404, {} );
		nock( 'https://public-api.wordpress.com' )
			.get( `/wpcom/v2/sites/${ testSite.ID }/hosting/wp-version` )
			.query( true )
			.reply( 200, '"latest"' );

		renderRoute( `/sites/${ testSite.slug }/settings`, { app: 'a4a' } );

		expect( await screen.findByRole( 'heading', { name: 'Settings' } ) ).toBeVisible();
	} );
} );
