/**
 * @vitest-environment jsdom
 */
import { screen, waitFor } from '@testing-library/react';
import nock from 'nock';
import {
	mockSiteOverview,
	mockPreferences,
	mockSite,
	renderRoute,
	testSite,
} from '../../../../../../test-utils/render-route';
import '..';
import '../..';
import '../../layout';
import type { Site } from '@automattic/api-core';

describe( '/sites/$siteSlug/site-building-in-progress', () => {
	beforeEach( () => {
		mockPreferences();
		nock( 'https://public-api.wordpress.com' )
			.get( `/rest/v1.2/sites/${ testSite.ID }/domains` )
			.query( true )
			.reply( 200, { domains: [] } );
	} );

	test( 'renders', async () => {
		mockSite( { ...testSite, options: { is_difm_lite_in_progress: true } } as unknown as Site );
		nock( 'https://public-api.wordpress.com' )
			.get( `/wpcom/v2/sites/${ testSite.ID }/do-it-for-me/website-content` )
			.query( true )
			.reply( 200, { is_website_content_submitted: true } );

		renderRoute( `/sites/${ testSite.slug }/site-building-in-progress` );

		expect(
			await screen.findByRole( 'heading', { name: 'Your content submission was successful!' } )
		).toBeVisible();
	} );

	test( 'redirects to /sites/$siteSlug when the site isn’t being built', async () => {
		mockSiteOverview();
		mockSite();

		const { router } = renderRoute( `/sites/${ testSite.slug }/site-building-in-progress` );

		await waitFor( () =>
			expect( router.state.location.pathname ).toBe( `/sites/${ testSite.slug }` )
		);
	} );
} );
