/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import {
	mockSite,
	mockSiteSettings,
	renderRoute,
	testSite,
} from '../../../../../../../test-utils/render-route';
import '..';
import '../../../layout';

describe( '/sites/$siteSlug/settings/web-application-firewall', () => {
	beforeEach( () => {
		mockSite();
		mockSiteSettings();
	} );

	test( 'renders', async () => {
		renderRoute( `/sites/${ testSite.slug }/settings/web-application-firewall` );

		expect(
			await screen.findByRole( 'heading', { name: 'Web Application Firewall (WAF)' } )
		).toBeVisible();
	} );
} );
