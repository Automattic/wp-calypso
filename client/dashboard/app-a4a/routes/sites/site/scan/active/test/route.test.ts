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
import '../../../../../../../agency/sites/site/scan-page';
import '../../../../../../../agency/sites/site/scan';
import '../../../../../../../agency/sites/site';
import '../../../../../../../agency/layout';

describe( '/sites/$siteSlug/scan/active', () => {
	test( 'renders', async () => {
		mockSite();
		mockAgencySite( { ...testAgencySite, has_scan: true } );
		mockSiteSettings();
		nock( 'https://public-api.wordpress.com' )
			.persist()
			.get( `/wpcom/v2/sites/${ testSite.ID }/scan` )
			.query( true )
			.reply( 200, {} );

		renderRoute( `/sites/${ testSite.slug }/scan/active`, { app: 'a4a' } );

		expect( await screen.findByRole( 'heading', { name: 'Scan' } ) ).toBeVisible();
	} );
} );
