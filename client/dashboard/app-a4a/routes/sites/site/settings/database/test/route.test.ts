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
import '../../../../../../../app-dotcom/routes/sites/site/settings/database';
import '../../../layout';
import '../../../../../layout';

describe( '/sites/$siteSlug/settings/database', () => {
	test( 'renders', async () => {
		mockSite();
		mockAgencySite();
		mockSiteSettings();

		renderRoute( `/sites/${ testSite.slug }/settings/database`, { app: 'a4a' } );

		expect( await screen.findByRole( 'heading', { name: 'Database' } ) ).toBeVisible();
	} );
} );
