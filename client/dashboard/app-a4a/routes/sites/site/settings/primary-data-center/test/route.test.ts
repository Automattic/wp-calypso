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
} from '../../../../../../../test-utils/render-route';
import '../../../../../../../app-dotcom/routes/sites/site/settings/primary-data-center';
import '../../../../../../../agency/sites/site';
import '../../../../../../../agency/layout';
import type { Site } from '@automattic/api-core';

describe( '/sites/$siteSlug/settings/primary-data-center', () => {
	test( 'renders', async () => {
		mockSite( { ...testSite, plan: { features: { active: [ 'sftp' ] } } } as unknown as Site );
		mockAgencySite();
		mockSiteSettings();
		nock( 'https://public-api.wordpress.com' )
			.get( `/wpcom/v2/sites/${ testSite.ID }/hosting/geo-affinity` )
			.query( true )
			.reply( 200, JSON.stringify( 'bur' ), { 'Content-Type': 'application/json' } );

		renderRoute( `/sites/${ testSite.slug }/settings/primary-data-center`, { app: 'a4a' } );

		expect( await screen.findByRole( 'heading', { name: 'Primary data center' } ) ).toBeVisible();
	} );
} );
