/**
 * @vitest-environment jsdom
 */

import config from '@automattic/calypso-config';
import { screen } from '@testing-library/react';
import nock from 'nock';
import {
	mockSite,
	mockSiteSettings,
	mockTeams,
	mockUserSettings,
	renderRoute,
	testSite,
} from '../../../../../../../test-utils/render-route';
import '..';
import '../../../layout';
import type { Site } from '@automattic/api-core';

describe( '/sites/$siteSlug/settings/ai-tools', () => {
	beforeEach( () => {
		config.enable( 'wordpress-ai-tools' );
		mockSite();
		mockUserSettings();
		mockSiteSettings();
		mockTeams();
		nock( 'https://public-api.wordpress.com' )
			.get( `/rest/v1.1/sites/${ testSite.ID }/big-sky-plugin` )
			.query( true )
			.reply( 200, {} );
	} );

	afterEach( () => {
		config.disable( 'wordpress-ai-tools' );
	} );

	test( 'renders', async () => {
		renderRoute( `/sites/${ testSite.slug }/settings/ai-tools` );

		expect( await screen.findByRole( 'heading', { name: 'AI tools' } ) ).toBeVisible();
	} );

	// Nothing seeds or mocks an assignment here, so a request for one fails the test.
	test( 'does not assign an eligible user when the route is only preloaded', async () => {
		const freeSite: Site = {
			...testSite,
			ID: 2,
			slug: 'free-site.wordpress.com',
			plan: { ...testSite.plan, product_slug: 'free_plan' } as Site[ 'plan' ],
			big_sky_enabled: false,
		};
		mockSite( freeSite );
		mockSiteSettings( freeSite );
		nock( 'https://public-api.wordpress.com' )
			.get( `/rest/v1.1/sites/${ freeSite.ID }/big-sky-plugin` )
			.query( true )
			.reply( 200, {} );
		const { router } = renderRoute( `/sites/${ testSite.slug }/settings/ai-tools`, {
			supports: { agentDiscovery: true },
		} );
		await screen.findByRole( 'heading', { name: 'AI tools' } );

		const matches = await router.preloadRoute( {
			to: '/sites/$siteSlug/settings/ai-tools',
			params: { siteSlug: freeSite.slug },
		} );

		expect( matches?.at( -1 )?.status ).toBe( 'success' );
	} );
} );
