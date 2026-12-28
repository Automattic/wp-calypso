/**
 * @vitest-environment jsdom
 */
import { disable, enable } from '@automattic/calypso-config';
import { createRootRoute, createRoute } from '@tanstack/react-router';
import { screen, waitFor, within } from '@testing-library/react';
import nock from 'nock';
import SiteSidebar from '..';
import { APP_CONTEXT_DEFAULT_CONFIG } from '../../../../app/context';
import { buildRealRoutes, renderAtPath } from '../../../../test-utils/render-at-path';
import { assignAgentDiscovery } from '../../../ai-tools/test/assign-agent-discovery';
import type { Site } from '@automattic/api-core';

const freeSimpleSite = {
	ID: 123,
	slug: 'example.wordpress.com',
	name: 'Example',
	URL: 'https://example.wordpress.com',
	jetpack: false,
	is_wpcom_atomic: false,
	plan: { product_slug: 'free_plan' },
	capabilities: { manage_options: true },
	big_sky_enabled: false,
	site_migration: {},
	options: {},
} as Site;

beforeAll( () => {
	buildRealRoutes( 'sites' );
	enable( 'wordpress-ai-tools' );
} );

afterAll( () => {
	disable( 'wordpress-ai-tools' );
} );

beforeEach( () => {
	window.localStorage.clear();
} );

// The site's routes, at the app's paths, without the app's loaders or screens.
function sidebarRoutes() {
	const root = createRootRoute();
	const site = createRoute( {
		getParentRoute: () => root,
		path: 'sites/$siteSlug',
		component: () => <SiteSidebar />,
	} );
	const page = ( path: string ) => createRoute( { getParentRoute: () => site, path } );

	return root.addChildren( [
		site.addChildren( [
			page( '/' ),
			page( 'settings' ),
			page( 'settings/ai-tools' ),
			page( 'settings/ai-tools/read' ),
		] ),
	] );
}

async function renderSidebar( site: Site, path = '' ) {
	nock( 'https://public-api.wordpress.com' )
		.get( `/rest/v1.1/sites/${ site.slug }` )
		.query( true )
		.reply( 200, site );

	renderAtPath( sidebarRoutes(), `/sites/${ site.slug }${ path }`, {
		config: {
			...APP_CONTEXT_DEFAULT_CONFIG,
			supports: { ...APP_CONTEXT_DEFAULT_CONFIG.supports, agentDiscovery: true },
		},
	} );

	await screen.findByRole( 'link', { name: 'Back to Sites' } );
}

function menuLinks() {
	const menu = screen
		.getAllByRole( 'navigation' )
		.find( ( navigation ) => within( navigation ).queryByRole( 'link', { name: 'Overview' } ) );
	return within( menu as HTMLElement ).getAllByRole( 'link' );
}

const currentLinks = () =>
	menuLinks()
		.filter( ( link ) => link.getAttribute( 'aria-current' ) === 'page' )
		.map( ( link ) => link.textContent );

describe( '<SiteSidebar>', () => {
	test( 'shows AI tools under Overview for a Free Simple site in the agent discovery treatment', async () => {
		assignAgentDiscovery( 'wp_agent_promotion' );

		await renderSidebar( freeSimpleSite );

		await screen.findByRole( 'link', { name: 'AI tools' } );
		const items = menuLinks().map( ( link ) => link.textContent );
		expect( items.slice( 0, 3 ) ).toEqual( [ 'Overview', 'AI tools', 'Domains' ] );
		expect( screen.getByRole( 'link', { name: 'AI tools' } ) ).toHaveAttribute(
			'href',
			'/sites/example.wordpress.com/settings/ai-tools'
		);
	} );

	// Nothing seeds or mocks an assignment here, so a request for one fails the test.
	test.each( [
		[
			'a migration is in progress',
			{ site_migration: { migration_status: 'migration-started-diy' } },
		],
		[
			'a trial has ended',
			{ was_hosting_trial: true, plan: { product_slug: 'free_plan', is_free: true } },
		],
		[ 'a site build is in progress', { options: { is_difm_lite_in_progress: true } } ],
	] )( 'neither assigns nor shows AI tools while %s', async ( _, overrides ) => {
		await renderSidebar( { ...freeSimpleSite, ...overrides } as Site );

		expect( screen.queryByRole( 'link', { name: 'AI tools' } ) ).not.toBeInTheDocument();
	} );

	test( 'keeps the menu as it is for control, with Settings highlighted on the AI tools page', async () => {
		assignAgentDiscovery( 'control' );

		await renderSidebar( freeSimpleSite, '/settings/ai-tools' );

		await waitFor( () => expect( currentLinks() ).toEqual( [ 'Settings' ] ) );
		expect( screen.queryByRole( 'link', { name: 'AI tools' } ) ).not.toBeInTheDocument();
	} );

	test( 'highlights AI tools alone on an AI tools subpage', async () => {
		assignAgentDiscovery( 'wp_agent_promotion' );

		await renderSidebar( freeSimpleSite, '/settings/ai-tools/read' );

		await screen.findByRole( 'link', { name: 'AI tools' } );
		expect( currentLinks() ).toEqual( [ 'AI tools' ] );
	} );
} );
