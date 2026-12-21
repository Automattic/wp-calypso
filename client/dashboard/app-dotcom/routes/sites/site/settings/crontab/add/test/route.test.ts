/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import {
	mockSite,
	mockSiteSettings,
	renderRoute,
	testSite,
} from '../../../../../../../../test-utils/render-route';
import '..';
import '../../../../layout';

describe( '/sites/$siteSlug/settings/crontab/add', () => {
	beforeEach( () => {
		mockSite();
		mockSiteSettings();
	} );

	test( 'renders', async () => {
		renderRoute( `/sites/${ testSite.slug }/settings/crontab/add` );

		expect( await screen.findByRole( 'heading', { name: 'Add scheduled job' } ) ).toBeVisible();
	} );
} );
