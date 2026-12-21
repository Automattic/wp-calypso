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
import {
	assignAgentDiscovery,
	mockActiveTheme,
} from '../../../ai-tools/test/assign-agent-discovery';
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

afterEach( () => {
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
			page( 'settings/php' ),
			page( 'settings/ai-tools' ),
			page( 'settings/ai-tools/read' ),
		] ),
	] );
}

async function renderSidebar( site: Site, path = '', theme?: nock.Scope ) {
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
	if ( theme ) {
		await waitFor( () => expect( theme.isDone() ).toBe( true ) );
	}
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

		await renderSidebar( freeSimpleSite, '', mockActiveTheme( freeSimpleSite ) );

		await screen.findByRole( 'link', { name: 'AI tools' } );
		const items = menuLinks().map( ( link ) => link.textContent );
		expect( items.slice( 0, 3 ) ).toEqual( [ 'Overview', 'AI tools', 'Domains' ] );
		expect( screen.getByRole( 'link', { name: 'AI tools' } ) ).toHaveAttribute(
			'href',
			'/sites/example.wordpress.com/settings/ai-tools'
		);
	} );

	test( 'does not show AI tools for a Free Simple site in control', async () => {
		assignAgentDiscovery( null );

		await renderSidebar( freeSimpleSite, '', mockActiveTheme( freeSimpleSite ) );

		expect( screen.queryByRole( 'link', { name: 'AI tools' } ) ).not.toBeInTheDocument();
	} );

	test.each( [
		[
			'a paid Simple site',
			{ ...freeSimpleSite, plan: { product_slug: 'value_bundle' } },
			'wp_agent_promotion',
		],
		[
			'a Free Simple site without manage_options',
			{ ...freeSimpleSite, capabilities: { manage_options: false } },
			'wp_agent_promotion',
		],
		[
			'a Free site that is not Simple',
			{ ...freeSimpleSite, is_wpcom_atomic: true },
			'wp_agent_promotion',
		],
	] )( 'does not show AI tools for %s', async ( _, site, variationName ) => {
		assignAgentDiscovery( variationName );

		await renderSidebar( site as Site );

		expect( screen.queryByRole( 'link', { name: 'AI tools' } ) ).not.toBeInTheDocument();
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

	test.each( [ '/settings/ai-tools', '/settings/ai-tools/read' ] )(
		'highlights AI tools alone on %s',
		async ( path ) => {
			assignAgentDiscovery( 'wp_agent_promotion' );

			await renderSidebar( freeSimpleSite, path, mockActiveTheme( freeSimpleSite ) );

			await screen.findByRole( 'link', { name: 'AI tools' } );
			expect( currentLinks() ).toEqual( [ 'AI tools' ] );
		}
	);

	test( 'still highlights Settings on its other pages', async () => {
		assignAgentDiscovery( 'wp_agent_promotion' );

		await renderSidebar( freeSimpleSite, '/settings/php', mockActiveTheme( freeSimpleSite ) );

		await screen.findByRole( 'link', { name: 'AI tools' } );
		expect( currentLinks() ).toEqual( [ 'Settings' ] );
	} );

	test( 'highlights Settings on the AI tools page when there is no AI tools item', async () => {
		assignAgentDiscovery( null );

		await renderSidebar( freeSimpleSite, '/settings/ai-tools', mockActiveTheme( freeSimpleSite ) );

		expect( currentLinks() ).toEqual( [ 'Settings' ] );
	} );
} );
