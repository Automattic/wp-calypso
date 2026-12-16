/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import {
	mockAgencySite,
	mockSite,
	mockSiteSettings,
	renderRoute,
	testSite,
} from '../../../../../../../test-utils/render-route';
import '../../../../../../../app-dotcom/routes/sites/site/settings/web-application-firewall';
import '../../../../../../../agency/sites/site';
import '../../../../../../../agency/layout';

describe( '/sites/$siteSlug/settings/web-application-firewall', () => {
	test( 'renders', async () => {
		mockSite();
		mockAgencySite();
		mockSiteSettings();

		renderRoute( `/sites/${ testSite.slug }/settings/web-application-firewall`, { app: 'a4a' } );

		expect(
			await screen.findByRole( 'heading', { name: 'Web Application Firewall (WAF)' } )
		).toBeVisible();
	} );
} );
