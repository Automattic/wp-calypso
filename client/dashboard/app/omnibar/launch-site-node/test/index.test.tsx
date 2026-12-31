/**
 * @vitest-environment jsdom
 */

import { Omnibar, buildOmnibarNodesFromAdminBarNodes } from '@automattic/omnibar';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import nock from 'nock';
import { render } from '../../../../test-utils';
import { useLaunchSiteNodeBuilder } from '../index';
import type { Site } from '@automattic/api-core';
import type { AdminBarNode } from '@automattic/omnibar';

const site = {
	ID: 1,
	name: 'Test Site',
	launch_status: 'unlaunched',
	site_migration: {},
	capabilities: { manage_options: true },
	plan: { is_free: false },
} as unknown as Site;

const launchSiteNode = {
	id: 'launch-site',
	title: '<span class="ab-icon"><svg></svg></span><span class="ab-label">Launch site</span>',
	parent: false,
	href: 'https://wordpress.com/setup/launch-site?siteSlug=test-site.wordpress.com&ref=wp-admin',
	group: false,
} as AdminBarNode;

function mockDomains( domains: object[] ) {
	nock( 'https://public-api.wordpress.com' )
		.persist()
		.get( '/rest/v1.2/all-domains' )
		.query( true )
		.reply( 200, { domains } );
}

function LaunchSiteNodeOmnibar( { site: currentSite = site }: { site?: Site } ) {
	const { nodeBuilder, panel } = useLaunchSiteNodeBuilder( { site: currentSite } );
	const { siteNodes } = buildOmnibarNodesFromAdminBarNodes( [ launchSiteNode ], {
		'launch-site': nodeBuilder,
	} );
	return (
		<>
			<Omnibar nodes={ { site: { id: 'site-name', title: currentSite.name }, siteNodes } } />
			{ panel }
		</>
	);
}

describe( '<Omnibar> launch site node', () => {
	test( 'shows the node', async () => {
		mockDomains( [] );

		render( <LaunchSiteNodeOmnibar /> );

		const toolbar = screen.getByRole( 'navigation', { name: 'Toolbar' } );
		const launchNode = await within( toolbar ).findByRole( 'button', { name: 'Launch site' } );
		expect( within( launchNode ).getByText( 'Launch site' ) ).toBeVisible();
	} );

	test( 'hides the node while a WordPress migration is in progress', async () => {
		const migratingSite = {
			...site,
			site_migration: { type: 'wordpress', status_v2: 'in_progress' },
		} as unknown as Site;

		render( <LaunchSiteNodeOmnibar site={ migratingSite } /> );

		const toolbar = screen.getByRole( 'navigation', { name: 'Toolbar' } );
		expect( within( toolbar ).queryByRole( 'button', { name: 'Launch site' } ) ).toBeNull();
	} );

	test( 'launches a paid site with a custom domain in place when clicking the node', async () => {
		const user = userEvent.setup();
		mockDomains( [
			{ domain: 'test-site.wordpress.com', blog_id: site.ID, subscription_id: null },
			{ domain: 'test-site.com', blog_id: site.ID, subscription_id: 123 },
		] );
		const launchScope = nock( 'https://public-api.wordpress.com' )
			.post( /\/sites\/1\/launch$/ )
			.reply( 200, {} );

		render( <LaunchSiteNodeOmnibar /> );

		const toolbar = screen.getByRole( 'navigation', { name: 'Toolbar' } );
		const launchButton = await within( toolbar ).findByRole( 'button', {
			name: 'Launch site',
		} );
		// The button stays disabled until the domains query settles, which is what
		// tells the launch flow the site has a custom domain and can launch in place.
		await waitFor( () => expect( launchButton ).toBeEnabled() );
		await user.click( launchButton );

		await waitFor( () => expect( launchScope.isDone() ).toBe( true ) );
		expect( screen.queryByRole( 'dialog' ) ).not.toBeInTheDocument();
	} );
} );
