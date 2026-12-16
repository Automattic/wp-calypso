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

describe( '/sites/$siteSlug/settings/agency', () => {
	beforeEach( () => {
		mockSite();
		mockSiteSettings();
	} );

	test( 'renders', async () => {
		renderRoute( `/sites/${ testSite.slug }/settings/agency` );

		expect( await screen.findByRole( 'heading', { name: 'Agency settings' } ) ).toBeVisible();
	} );
} );
