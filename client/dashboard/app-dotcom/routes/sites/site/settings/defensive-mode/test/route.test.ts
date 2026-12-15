/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import {
	mockPreferences,
	mockSite,
	mockSiteSettings,
	renderRoute,
	testSite,
} from '../../../../../../../test-utils/render-route';
import '..';
import '../../../layout';

describe( '/sites/$siteSlug/settings/defensive-mode', () => {
	beforeEach( () => {
		mockPreferences();
	} );

	test( 'renders', async () => {
		mockSiteSettings();
		mockSite();

		renderRoute( `/sites/${ testSite.slug }/settings/defensive-mode` );

		expect( await screen.findByRole( 'heading', { name: 'Defensive mode' } ) ).toBeVisible();
	} );
} );
