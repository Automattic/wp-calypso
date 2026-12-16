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
import '../../../../../../../app-dotcom/routes/sites/site/settings/static-file-404';
import '../../../../../../../agency/sites/site';
import '../../../../../../../agency/layout';

describe( '/sites/$siteSlug/settings/static-file-404', () => {
	test( 'renders', async () => {
		mockSite();
		mockAgencySite();
		mockSiteSettings();

		renderRoute( `/sites/${ testSite.slug }/settings/static-file-404`, { app: 'a4a' } );

		expect(
			await screen.findByRole( 'heading', { name: 'Handling requests for nonexistent assets' } )
		).toBeVisible();
	} );
} );
