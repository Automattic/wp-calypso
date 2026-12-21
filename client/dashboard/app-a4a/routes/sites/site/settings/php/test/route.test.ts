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
import '../../../../../../../app-dotcom/routes/sites/site/settings/php';
import '../../../layout';
import '../../../../../layout';

describe( '/sites/$siteSlug/settings/php', () => {
	test( 'renders', async () => {
		mockSite();
		mockAgencySite();
		mockSiteSettings();

		renderRoute( `/sites/${ testSite.slug }/settings/php`, { app: 'a4a' } );

		expect( await screen.findByRole( 'heading', { name: 'PHP' } ) ).toBeVisible();
	} );
} );
