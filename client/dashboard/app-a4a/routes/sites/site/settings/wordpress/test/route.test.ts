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
import '../../../../../../../app-dotcom/routes/sites/site/settings/wordpress';
import '../../../../../../../agency/sites/site';
import '../../../../../../../agency/layout';

describe( '/sites/$siteSlug/settings/wordpress', () => {
	test( 'renders', async () => {
		mockSite();
		mockAgencySite();
		mockSiteSettings();

		renderRoute( `/sites/${ testSite.slug }/settings/wordpress`, { app: 'a4a' } );

		expect( await screen.findByRole( 'heading', { name: 'WordPress' } ) ).toBeVisible();
	} );
} );
