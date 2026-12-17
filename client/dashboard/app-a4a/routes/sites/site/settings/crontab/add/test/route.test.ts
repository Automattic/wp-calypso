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
} from '../../../../../../../../test-utils/render-route';
import '../../../../../../../../app-dotcom/routes/sites/site/settings/crontab/add';
import '../../../../layout';
import '../../../../../../layout';

describe( '/sites/$siteSlug/settings/crontab/add', () => {
	test( 'renders', async () => {
		mockSite();
		mockAgencySite();
		mockSiteSettings();

		renderRoute( `/sites/${ testSite.slug }/settings/crontab/add`, { app: 'a4a' } );

		expect( await screen.findByRole( 'heading', { name: 'Add scheduled job' } ) ).toBeVisible();
	} );
} );
