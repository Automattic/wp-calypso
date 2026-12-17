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
import '../../../../../../../app-dotcom/routes/sites/site/settings/defensive-mode';
import '../../../layout';
import '../../../../../layout';

describe( '/sites/$siteSlug/settings/defensive-mode', () => {
	test( 'renders', async () => {
		mockSite();
		mockAgencySite();
		mockSiteSettings();

		renderRoute( `/sites/${ testSite.slug }/settings/defensive-mode`, { app: 'a4a' } );

		expect( await screen.findByRole( 'heading', { name: 'Defensive mode' } ) ).toBeVisible();
	} );
} );
