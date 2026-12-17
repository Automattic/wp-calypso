/**
 * @vitest-environment jsdom
 */

import { screen, waitFor } from '@testing-library/react';
import nock from 'nock';
import { mockSite, renderRoute, testSite } from '../../../../../../../test-utils/render-route';
import '..';
import '../../../layout';
import '../..';
import type { Site } from '@automattic/api-core';

const sourceUrl = 'https://source.example.com';

describe( '/sites/$siteSlug/migration-overview/share-access', () => {
	function mockMigrationStatus() {
		nock( 'https://s0.wp.com' )
			.get( /^\/mshots\/v1\// )
			.reply( 200 )
			.persist();
		nock( 'https://public-api.wordpress.com' )
			.persist()
			.get( `/wpcom/v2/sites/${ testSite.ID }/wordpress-migration/status` )
			.query( true )
			.reply( 200, { source_url: sourceUrl, findings: [] } );
		nock( 'https://public-api.wordpress.com' )
			.get( `/wpcom/v2/sites/${ testSite.ID }/wordpress-migration/configure` )
			.query( true )
			.reply( 200, {} );
	}

	test( 'renders', async () => {
		mockSite( {
			...testSite,
			site_migration: { type: 'assisted-wordpress', status_v2: 'pending' },
		} as unknown as Site );
		mockMigrationStatus();
		nock( 'https://public-api.wordpress.com' )
			.persist()
			.get( '/wpcom/v2/imports/analyze-url' )
			.query( true )
			.reply( 200, { platform: 'wordpress', url: sourceUrl } );

		renderRoute( `/sites/${ testSite.slug }/migration-overview/share-access` );

		expect(
			await screen.findByRole( 'heading', { name: 'Our team needs access to your site' } )
		).toBeVisible();
	} );

	test( 'redirects to /migration-overview when the customer is running the migration themselves', async () => {
		mockSite( {
			...testSite,
			site_migration: { type: 'wordpress', status_v2: 'pending' },
		} as unknown as Site );
		mockMigrationStatus();

		const { router } = renderRoute( `/sites/${ testSite.slug }/migration-overview/share-access` );

		await waitFor( () =>
			expect( router.state.location.pathname ).toBe(
				`/sites/${ testSite.slug }/migration-overview`
			)
		);
	} );

	test( 'redirects to /migration-overview when the site can’t be read', async () => {
		nock( 'https://public-api.wordpress.com' )
			.persist()
			.get( `/rest/v1.1/sites/${ testSite.slug }` )
			.query( true )
			.reply( 404, { error: 'unknown_blog', message: 'Unknown site' } );

		const { router } = renderRoute( `/sites/${ testSite.slug }/migration-overview/share-access` );

		await waitFor( () =>
			expect( router.state.location.pathname ).toBe(
				`/sites/${ testSite.slug }/migration-overview`
			)
		);
	} );
} );
