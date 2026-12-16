/**
 * @vitest-environment jsdom
 */

import { HostingFeatures } from '@automattic/api-core';
import { screen } from '@testing-library/react';
import nock from 'nock';
import {
	mockAgencySite,
	mockSite,
	renderRoute,
	testSite,
} from '../../../../../../test-utils/render-route';
import '../../../../../../app-dotcom/routes/sites/site/deployments';
import '../../../../../../app-dotcom/routes/sites/site/deployments/layout';
import '../../../../../../agency/sites/site';
import '../../../../../../agency/layout';
import type { Site } from '@automattic/api-core';

describe( '/sites/$siteSlug/deployments', () => {
	test( 'renders', async () => {
		mockSite( {
			...testSite,
			plan: { features: { active: [ HostingFeatures.DEPLOYMENT ] } },
		} as unknown as Site );
		mockAgencySite();
		nock( 'https://public-api.wordpress.com' )
			.persist()
			.get( `/wpcom/v2/sites/${ testSite.ID }/hosting/code-deployments` )
			.query( true )
			.reply( 200, [] );

		renderRoute( `/sites/${ testSite.slug }/deployments`, { app: 'a4a' } );

		expect( await screen.findByRole( 'heading', { name: 'Deployments' } ) ).toBeVisible();
	} );
} );
