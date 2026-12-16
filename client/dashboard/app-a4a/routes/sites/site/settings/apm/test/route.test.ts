/**
 * @vitest-environment jsdom
 */

import config from '@automattic/calypso-config';
import { screen } from '@testing-library/react';
import {
	mockAgencySite,
	mockSite,
	mockSiteSettings,
	mockTeams,
	renderRoute,
	testSite,
} from '../../../../../../../test-utils/render-route';
import '../../../../../../../app-dotcom/routes/sites/site/settings/apm';
import '../../../../../../../agency/sites/site';
import '../../../../../../../agency/layout';

describe( '/sites/$siteSlug/settings/apm', () => {
	afterEach( () => {
		config.disable( 'performance/apm' );
	} );

	test( 'renders', async () => {
		config.enable( 'performance/apm' );
		mockSite();
		mockAgencySite();
		mockSiteSettings();
		mockTeams( [ { slug: 'a8c' } ] );

		renderRoute( `/sites/${ testSite.slug }/settings/apm`, { app: 'a4a' } );

		expect(
			await screen.findByRole( 'heading', {
				name: 'Application Performance Monitoring (unreleased, not enabled in production)',
			} )
		).toBeVisible();
	} );
} );
