/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import {
	defaultUser,
	mockSite,
	mockSiteSettings,
	renderRoute,
	testSite,
} from '../../../../../../../test-utils/render-route';
import '..';
import '../../../layout';
import type { Site } from '@automattic/api-core';

describe( '/sites/$siteSlug/settings/transfer-site', () => {
	beforeEach( () => {
		mockSite( { ...testSite, site_owner: defaultUser.ID } as Site );
		mockSiteSettings();
	} );

	test( 'renders', async () => {
		renderRoute( `/sites/${ testSite.slug }/settings/transfer-site` );

		expect( await screen.findByRole( 'heading', { name: 'Transfer site' } ) ).toBeVisible();
	} );
} );
