/**
 * @vitest-environment jsdom
 */

import { HostingFeatures } from '@automattic/api-core';
import { screen } from '@testing-library/react';
import nock from 'nock';
import {
	mockPreferences,
	mockSite,
	renderRoute,
	testSite,
} from '../../../../../../test-utils/render-route';
import '..';
import '../layout';
import '../../layout';
import type { Site } from '@automattic/api-core';

describe( '/sites/$siteSlug/deployments', () => {
	beforeEach( () => {
		mockPreferences();
		nock( 'https://public-api.wordpress.com' )
			.persist()
			.get( `/wpcom/v2/sites/${ testSite.ID }/hosting/code-deployments` )
			.query( true )
			.reply( 200, [] );
	} );

	test( 'renders', async () => {
		mockSite( {
			...testSite,
			plan: { features: { active: [ HostingFeatures.DEPLOYMENT ] } },
		} as unknown as Site );

		renderRoute( `/sites/${ testSite.slug }/deployments` );

		expect( await screen.findByRole( 'heading', { name: 'Deployments' } ) ).toBeVisible();
	} );
} );
