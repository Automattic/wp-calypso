/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import nock from 'nock';
import {
	mockAgencySite,
	mockSite,
	mockSiteOverview,
	renderRoute,
	testSite,
} from '../../../../../test-utils/render-route';
import '..';
import '../layout';
import '../../../layout';

describe( '/sites/$siteSlug', () => {
	test( 'renders', async () => {
		mockSite();
		mockAgencySite();
		mockSiteOverview();
		nock( 'https://public-api.wordpress.com' )
			.get( `/wpcom/v2/sites/${ testSite.ID }/site-profiler/pages` )
			.query( true )
			.reply( 200, [] );

		renderRoute( `/sites/${ testSite.slug }`, { app: 'a4a' } );

		expect( await screen.findByRole( 'heading', { name: 'Test Site' } ) ).toBeVisible();
	} );

	test.each( [
		{ connected: true, heading: 'Public' },
		{ connected: false, heading: 'Connection issue' },
	] )(
		'shows "$heading" when the site fetch fails and the connection test returns $connected',
		async ( { connected, heading } ) => {
			const api = nock( 'https://public-api.wordpress.com' ).persist();
			api
				.get( `/rest/v1.1/sites/${ testSite.slug }` )
				.query( ( query ) => ! query.force )
				.reply( 400, {
					error: 'jetpack_error',
					message:
						'The Jetpack site is inaccessible or returned an error: requested method jetpack.jsonAPI does not exist. [-32601]',
				} );
			api
				.get( `/rest/v1.1/sites/${ testSite.slug }` )
				.query( ( query ) => query.force === 'wpcom' )
				.reply( 200, { ...testSite, jetpack_connection: true } );
			api
				.get( `/rest/v1.1/jetpack-blogs/${ testSite.ID }/test-connection` )
				.query( true )
				.reply( 200, { connected } );
			api
				.get( `/wpcom/v2/sites/${ testSite.ID }/site-profiler/pages` )
				.query( true )
				.reply( 200, [] );
			mockAgencySite();
			mockSiteOverview();

			renderRoute( `/sites/${ testSite.slug }`, { app: 'a4a' } );

			expect( await screen.findByText( heading ) ).toBeVisible();
			expect( screen.queryAllByText( 'Jetpack is unable to reach your site.' ) ).toHaveLength(
				connected ? 0 : 1
			);
		}
	);
} );
