/**
 * @vitest-environment jsdom
 */

import { HostingFeatures } from '@automattic/api-core';
import { screen } from '@testing-library/react';
import {
	mockPreferences,
	mockSite,
	renderRoute,
	testSite,
} from '../../../../test-utils/render-route';
import '..';
import '../layout';
import '../../layout';
import type { Site } from '@automattic/api-core';

describe( '/sites/$siteSlug/deployments', () => {
	beforeEach( () => {
		mockPreferences();
	} );

	test( 'renders', async () => {
		mockSite( {
			...testSite,
			plan: { features: { active: [ HostingFeatures.DEPLOYMENT ] } },
		} as unknown as Site );

		await renderRoute( `/sites/${ testSite.slug }/deployments` );

		expect( await screen.findByRole( 'heading', { name: 'Deployments' } ) ).toBeVisible();
	} );
} );
