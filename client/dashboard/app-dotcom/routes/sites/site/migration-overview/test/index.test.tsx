/**
 * @vitest-environment jsdom
 */

import { siteBySlugQuery, siteWordPressMigrationStatusQuery } from '@automattic/api-queries';
import { screen, waitFor } from '@testing-library/react';
import nock from 'nock';
import SiteMigrationOverviewScreen from '..';
import { render } from '../../../../../../test-utils';
import type { Site, WordPressMigrationStatus } from '@automattic/api-core';

const siteSlug = 'test-site.wordpress.com';

function createSite( migrationStatus: string | null ): Site {
	return {
		ID: 1,
		slug: siteSlug,
		name: 'Test Site',
		URL: `https://${ siteSlug }`,
		site_migration: {
			migration_status: migrationStatus,
		},
		options: {},
	} as unknown as Site;
}

function mockSiteApi( site: Site ) {
	return nock( 'https://public-api.wordpress.com' )
		.get( `/rest/v1.1/sites/${ siteSlug }` )
		.query( true )
		.reply( 200, site );
}

describe( '<SiteMigrationOverviewScreen>', () => {
	test( 'waits on a loader while a site just set up as a migration is prepared', async () => {
		mockSiteApi( createSite( null ) );

		render( <SiteMigrationOverviewScreen siteSlug={ siteSlug } isPreparing /> );

		expect(
			await screen.findByRole( 'heading', { name: 'Setting up your new site' } )
		).toBeVisible();
		expect( screen.queryByRole( 'button' ) ).not.toBeInTheDocument();
	} );

	test( 'does not hold a site handed to our team on the loader', async () => {
		mockSiteApi( {
			...createSite( null ),
			site_migration: { type: 'assisted-wordpress', status_v2: 'pending' },
		} as unknown as Site );
		nock( 'https://public-api.wordpress.com' )
			.get( '/wpcom/v2/sites/1/wordpress-migration/status' )
			.query( true )
			.reply( 200, { source_url: 'https://source.example.com', findings: [] } );

		render( <SiteMigrationOverviewScreen siteSlug={ siteSlug } isPreparing /> );

		expect(
			await screen.findByRole( 'heading', { name: 'Give our team access to your site' } )
		).toBeVisible();
		expect(
			screen.queryByRole( 'heading', { name: 'Setting up your new site' } )
		).not.toBeInTheDocument();
	} );

	test( 'shows migration content when migration is in progress', async () => {
		mockSiteApi( createSite( 'migration-started-diy' ) );

		const { router } = render( <SiteMigrationOverviewScreen siteSlug={ siteSlug } /> );

		await waitFor( () => expect( screen.getByText( 'Your migration is underway' ) ).toBeVisible() );

		expect( router.state.location.pathname ).toBe( '/' );
	} );

	test( 'redirects to the overview with a notice after cancellation', async () => {
		mockSiteApi( createSite( 'migration-started-diy' ) );

		const { queryClient, router } = render( <SiteMigrationOverviewScreen siteSlug={ siteSlug } /> );

		await waitFor( () => expect( screen.getByText( 'Your migration is underway' ) ).toBeVisible() );

		const historyLength = router.history.length;
		queryClient.setQueryData( siteWordPressMigrationStatusQuery( 1 ).queryKey, {
			status: 'cancelled',
		} as WordPressMigrationStatus );
		mockSiteApi( createSite( 'migration-cancelled-diy' ) );
		await queryClient.invalidateQueries( { queryKey: siteBySlugQuery( siteSlug ).queryKey } );

		await waitFor( () => expect( router.state.location.pathname ).toBe( `/sites/${ siteSlug }` ) );
		expect( router.state.location.search ).toEqual( { flash: 'migration-cancelled' } );
		expect( router.history.length ).toBe( historyLength );
	} );

	test( 'leaves the preparing state for a migration that has already finished', async () => {
		mockSiteApi( {
			...createSite( null ),
			site_migration: { type: 'wordpress', status_v2: 'completed' },
		} as unknown as Site );

		nock( 'https://public-api.wordpress.com' )
			.get( '/wpcom/v2/sites/1/wordpress-migration/status' )
			.query( true )
			.reply( 200, { status: 'completed' } );
		nock( 'https://public-api.wordpress.com' )
			.get( '/wpcom/v2/sites/1/wordpress-migration/configure' )
			.query( true )
			.optionally()
			.reply( 200, { available_source_connections: [] } );

		const { router } = render( <SiteMigrationOverviewScreen siteSlug={ siteSlug } isPreparing /> );

		await waitFor( () => expect( router.state.location.pathname ).toBe( `/sites/${ siteSlug }` ) );
		expect( screen.queryByText( 'Setting up your new site' ) ).not.toBeInTheDocument();
	} );
} );
