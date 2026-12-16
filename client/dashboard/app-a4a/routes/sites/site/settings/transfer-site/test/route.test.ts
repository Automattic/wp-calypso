/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import {
	defaultUser,
	mockAgencySite,
	mockSite,
	mockSiteSettings,
	renderRoute,
	testSite,
} from '../../../../../../../test-utils/render-route';
import '../../../../../../../app-dotcom/routes/sites/site/settings/transfer-site';
import '../../../../../../../agency/sites/site';
import '../../../../../../../agency/layout';
import type { Site } from '@automattic/api-core';

describe( '/sites/$siteSlug/settings/transfer-site', () => {
	test( 'renders', async () => {
		mockSite( { ...testSite, site_owner: defaultUser.ID } as Site );
		mockAgencySite();
		mockSiteSettings();

		renderRoute( `/sites/${ testSite.slug }/settings/transfer-site`, { app: 'a4a' } );

		expect( await screen.findByRole( 'heading', { name: 'Transfer site' } ) ).toBeVisible();
	} );
} );
