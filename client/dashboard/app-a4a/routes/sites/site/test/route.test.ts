/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import nock from 'nock';
import {
	mockAgencySite,
	mockSite,
	mockSiteOverview,
	renderRoute,
	testSite,
} from '../../../../../test-utils/render-route';
import '../../../../../agency/sites/site/overview';
import '../../../../../agency/sites/site';
import '../../../../../agency/layout';

describe( '/sites/$siteSlug', () => {
	test( 'renders', async () => {
		mockSite();
		mockAgencySite();
		mockSiteOverview();
		nock( 'https://public-api.wordpress.com' )
			.get( `/wpcom/v2/sites/${ testSite.ID }/site-profiler/pages` )
			.query( true )
			.reply( 200, [] );

		renderRoute( `/sites/${ testSite.slug }`, { app: 'a4a' } );

		expect( await screen.findByRole( 'heading', { name: 'Test Site' } ) ).toBeVisible();
	} );
} );
