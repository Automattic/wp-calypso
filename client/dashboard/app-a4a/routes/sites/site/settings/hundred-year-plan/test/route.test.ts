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
import '../../../../../../../app-dotcom/routes/sites/site/settings/hundred-year-plan';
import '../../../../../../../agency/sites/site';
import '../../../../../../../agency/layout';
import type { Site } from '@automattic/api-core';

describe( '/sites/$siteSlug/settings/hundred-year-plan', () => {
	test( 'renders', async () => {
		mockSite( {
			...testSite,
			plan: { features: { active: [ 'legacy-contact' ] } },
		} as unknown as Site );
		mockAgencySite();
		mockSiteSettings();

		renderRoute( `/sites/${ testSite.slug }/settings/hundred-year-plan`, { app: 'a4a' } );

		expect( await screen.findByRole( 'heading', { name: 'Control your legacy' } ) ).toBeVisible();
	} );
} );
