/**
 * @vitest-environment jsdom
 */

import {
	queryClient,
	rawUserPreferencesQuery,
	siteBySlugQuery,
	siteMediaStorageQuery,
	wowFunnelPendingQuery,
} from '@automattic/api-queries';
import { createRouter, defaultParseSearch } from '@tanstack/react-router';
import nock from 'nock';
import { siteBackupsRoute } from '../../../app-dotcom/routes/sites/site/backups/route';
import { siteLogsRoute } from '../../../app-dotcom/routes/sites/site/logs/route';
import { siteMigrationShareAccessRoute } from '../../../app-dotcom/routes/sites/site/migration-overview/share-access/route';
import { siteOverviewRoute } from '../../../app-dotcom/routes/sites/site/route';
import { createSitesRoutes } from '../../../app-dotcom/routes/tree';
import { APP_CONTEXT_DEFAULT_CONFIG } from '../../context';
import { rootRoute } from '../root';
import type { Site } from '@automattic/api-core';

const site = {
	ID: 1,
	slug: 'test-site.wordpress.com',
	URL: 'https://test-site.wordpress.com',
	name: 'Test Site',
};

beforeEach( () => {
	queryClient.clear();
} );

describe( 'date range routes search', () => {
	test.each( [
		[ 'siteLogsRoute', siteLogsRoute ],
		[ 'siteBackupsRoute', siteBackupsRoute ],
	] )( '%s normalizes millisecond from/to params to seconds', ( _, route ) => {
		const validateSearch = route.options.validateSearch as unknown as (
			search: Record< string, unknown >
		) => { from?: number; to?: number };

		const search = validateSearch( defaultParseSearch( '?from=1729987200000&to=1730159999000' ) );

		expect( search ).toMatchObject( { from: 1729987200, to: 1730159999 } );
	} );
} );

test( 'returns to the migration overview when Share access cannot read the site', async () => {
	const config = {
		...APP_CONTEXT_DEFAULT_CONFIG,
		supports: { ...APP_CONTEXT_DEFAULT_CONFIG.supports, sites: true },
	};
	createRouter( {
		routeTree: rootRoute.addChildren( createSitesRoutes( config ) ),
		context: { config },
	} );

	const request = nock( 'https://public-api.wordpress.com' )
		.get( `/rest/v1.1/sites/${ site.slug }` )
		.query( true )
		.reply( 404, { error: 'unknown_blog', message: 'Unknown site' } );
	const beforeLoad = siteMigrationShareAccessRoute.options.beforeLoad as unknown as ( options: {
		cause: 'enter';
		params: { siteSlug: string };
	} ) => Promise< unknown >;

	await expect(
		beforeLoad( { cause: 'enter', params: { siteSlug: site.slug } } )
	).rejects.toMatchObject( {
		options: { to: '/sites/$siteSlug/migration-overview', params: { siteSlug: site.slug } },
	} );
	expect( request.isDone() ).toBe( true );
} );

describe( 'site overview loader', () => {
	const loadOverview = ( overviewSite: Partial< Site > ) => {
		queryClient.setQueryData( siteBySlugQuery( site.slug ).queryKey, {
			...site,
			site_migration: {},
			...overviewSite,
		} as Site );
		queryClient.setQueryData( rawUserPreferencesQuery().queryKey, {} );
		queryClient.setQueryData( siteMediaStorageQuery( site.ID ).queryKey, {} as never );
		const loader = siteOverviewRoute.options.loader as unknown as ( options: {
			params: { siteSlug: string };
			deps: { importSessionId?: string };
			preload: boolean;
		} ) => Promise< unknown >;
		return loader( { params: { siteSlug: site.slug }, deps: {}, preload: false } );
	};
	const migratedFreeAtomicSite = {
		is_wpcom_atomic: true,
		plan: { is_free: true },
		site_migration: { type: 'wordpress' },
	} as Partial< Site >;

	test( 'settles whether a migrated Free Atomic site is a preview, so its notice is known before paint', async () => {
		nock( 'https://public-api.wordpress.com' )
			.get( '/wpcom/v2/wow-funnel/pending' )
			.query( true )
			.reply( 200, { pending: false, preview_sites: [ { blog_id: site.ID } ] } );

		await loadOverview( migratedFreeAtomicSite );

		expect( queryClient.getQueryData( wowFunnelPendingQuery().queryKey ) ).toEqual( {
			pending: false,
			preview_sites: [ { blog_id: site.ID } ],
		} );
	} );

	test( 'loads the overview even when the preview lookup fails', async () => {
		nock( 'https://public-api.wordpress.com' )
			.get( '/wpcom/v2/wow-funnel/pending' )
			.query( true )
			.reply( 500, { error: 'oops', message: 'Oops' } );

		await expect( loadOverview( migratedFreeAtomicSite ) ).resolves.not.toThrow();
	} );

	test( 'does not ask about a site that cannot be a migrated preview', async () => {
		await loadOverview( {
			...migratedFreeAtomicSite,
			plan: { is_free: false },
		} as Partial< Site > );

		expect( queryClient.getQueryData( wowFunnelPendingQuery().queryKey ) ).toBeUndefined();
	} );
} );
