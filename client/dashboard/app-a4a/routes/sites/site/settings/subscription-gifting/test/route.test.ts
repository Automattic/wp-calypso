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
import '../../../../../../../app-dotcom/routes/sites/site/settings/subscription-gifting';
import '../../../../../../../agency/sites/site';
import '../../../../../../../agency/layout';
import type { Site } from '@automattic/api-core';

describe( '/sites/$siteSlug/settings/subscription-gifting', () => {
	test( 'renders', async () => {
		mockSite( {
			...testSite,
			plan: { features: { active: [ 'subscription-gifting' ] } },
		} as unknown as Site );
		mockAgencySite();
		mockSiteSettings();

		renderRoute( `/sites/${ testSite.slug }/settings/subscription-gifting`, { app: 'a4a' } );

		expect(
			await screen.findByRole( 'heading', { name: 'Accept a gift subscription' } )
		).toBeVisible();
	} );
} );
