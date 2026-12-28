/**
 * @vitest-environment jsdom
 */
import { createRouter } from '@tanstack/react-router';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import nock from 'nock';
import { useState } from 'react';
import { vi } from 'vitest';
import { MigrationCompletedNotice, useShouldShowMigrationCompletedNotice } from '..';
import { APP_CONTEXT_DEFAULT_CONFIG } from '../../../../../app/context';
import { rootRoute } from '../../../../../app/router/root';
import { createDomainsRoutes } from '../../../../../app-dotcom/routes/tree';
import { queryClient, renderLoaded } from '../../../../../test-utils';
import type { Site } from '@automattic/api-core';
import type { QueryClient } from '@tanstack/react-query';

// The domain routes only get their `fullPath` once a router builds the real route tree.
beforeAll( () => {
	createRouter( {
		routeTree: rootRoute.addChildren( createDomainsRoutes() ),
		context: { config: APP_CONTEXT_DEFAULT_CONFIG },
	} );
} );

const siteId = 123;
const HOUR_IN_SECONDS = 60 * 60;
const now = Math.floor( Date.now() / 1000 );

function mockPreferences() {
	return nock( 'https://public-api.wordpress.com' )
		.get( '/rest/v1.1/me/preferences' )
		.query( true )
		.reply( 200, { calypso_preferences: {} } )
		.post( '/rest/v1.1/me/preferences' )
		.reply( 200, ( request: Request ) => request.json() );
}

let mockDomainsResponse: [ number, unknown ] = [ 200, { domains: [] } ];

function mockDomains( domains: { domain: string; blog_id: number }[] ) {
	mockDomainsResponse = [ 200, { domains } ];
}

async function waitForDomains( client: QueryClient, status: 'success' | 'error' = 'success' ) {
	await waitFor( () =>
		expect( client.getQueryState( [ 'domains', 'all' ] )?.status ).toBe( status )
	);
}

function getConnectLink() {
	return screen.getByRole( 'link', { name: 'Connect domain name' } ).getAttribute( 'href' );
}

function completedSite( {
	hoursAgo,
	url = 'https://example.wpcomstaging.com',
	id = siteId,
}: {
	hoursAgo: number;
	url?: string;
	id?: number;
} ) {
	return {
		ID: id,
		slug: 'example.wpcomstaging.com',
		URL: url,
		site_migration: {
			type: 'wordpress',
			status_v2: 'completed',
			source_domain: 'example.com',
			completed_at: now - hoursAgo * HOUR_IN_SECONDS,
			in_progress: false,
			is_complete: true,
		},
	} as Site;
}

function Harness( { site }: { site: Site } ) {
	const shouldShow = useShouldShowMigrationCompletedNotice( site );
	return shouldShow ? <MigrationCompletedNotice key={ site.ID } site={ site } /> : <p>No notice</p>;
}

beforeEach( () => {
	window.localStorage.clear();
	nock( 'https://public-api.wordpress.com' )
		.persist()
		.get( '/rest/v1.2/all-domains' )
		.query( true )
		.reply( () => mockDomainsResponse );
} );
afterEach( () => {
	mockDomainsResponse = [ 200, { domains: [] } ];
	window._sva = undefined;
} );

test( 'confirms a migration that just finished, with a link to connect its domain', async () => {
	mockPreferences();
	const { queryClient: client } = await renderLoaded(
		<Harness site={ completedSite( { hoursAgo: 1 } ) } />
	);

	await waitFor( () => expect( screen.getByText( 'Your site is ready' ) ).toBeInTheDocument() );
	expect(
		screen.getByText(
			'We’ve copied over example.com. Connect your domain name so visitors find the new site.'
		)
	).toBeVisible();
	await waitForDomains( client );
	expect( getConnectLink() ).toContain( '/setup/domain/use-my-domain' );
	expect( getConnectLink() ).toContain( 'initialQuery=example.com' );
	expect( getConnectLink() ).toContain( 'step=transfer-or-connect' );
} );

test( 'confirms the copy on a preview, leaving the next steps to its Overview, until dismissed', async () => {
	const user = userEvent.setup();
	const scope = mockPreferences();
	nock( 'https://public-api.wordpress.com' )
		.get( '/wpcom/v2/wow-funnel/pending' )
		.reply( 200, {
			pending: false,
			preview_sites: [
				{
					blog_id: siteId,
					site_slug: 'example.wpcomstaging.com',
					expires_at: now + 6.5 * 24 * HOUR_IN_SECONDS,
				},
			],
		} );
	const site = {
		...completedSite( { hoursAgo: 1 } ),
		is_wpcom_atomic: true,
		plan: { is_free: true },
	} as Site;
	await renderLoaded( <Harness site={ site } /> );

	expect( await screen.findByText( 'Copy complete' ) ).toBeVisible();
	expect( screen.getByText( 'We’ve copied example.com to this new preview site.' ) ).toBeVisible();
	expect( screen.queryByText( 'Your site is ready' ) ).not.toBeInTheDocument();
	expect( screen.queryByRole( 'link' ) ).not.toBeInTheDocument();

	await user.click( screen.getByRole( 'button', { name: 'Dismiss' } ) );
	expect( screen.queryByText( 'Copy complete' ) ).not.toBeInTheDocument();
	await waitFor( () => expect( scope.isDone() ).toBe( true ) );
} );

test( 'links to the connection setup once the domain is on the site', async () => {
	mockPreferences();
	mockDomains( [ { domain: 'example.com', blog_id: siteId } ] );
	await renderLoaded( <Harness site={ completedSite( { hoursAgo: 1 } ) } /> );

	await waitFor( () =>
		expect( getConnectLink() ).toMatch( /\/domains\/example\.com\/domain-connection-setup$/ )
	);
} );

test( 'keeps the use-my-domain link when the domain is on another site', async () => {
	mockPreferences();
	mockDomains( [ { domain: 'example.com', blog_id: 456 } ] );
	const { queryClient: client } = await renderLoaded(
		<Harness site={ completedSite( { hoursAgo: 1 } ) } />
	);

	await waitForDomains( client );
	expect( getConnectLink() ).toContain( '/setup/domain/use-my-domain' );
} );

test( 'keeps the use-my-domain link when the domains fail to load', async () => {
	mockPreferences();
	mockDomainsResponse = [ 500, { error: 'unknown' } ];
	const { queryClient: client } = await renderLoaded(
		<Harness site={ completedSite( { hoursAgo: 1 } ) } />
	);

	await waitForDomains( client, 'error' );
	expect( getConnectLink() ).toContain( '/setup/domain/use-my-domain' );
} );

test( 'confirms a migration that just finished even when its domain is already primary', async () => {
	mockPreferences();
	await renderLoaded(
		<Harness site={ completedSite( { hoursAgo: 1, url: 'https://example.com' } ) } />
	);

	await waitFor( () => expect( screen.getByText( 'Your site is ready' ) ).toBeInTheDocument() );
	expect( screen.getByText( 'We’ve copied over example.com.' ) ).toBeVisible();
	expect( screen.queryByRole( 'link', { name: /Connect/ } ) ).not.toBeInTheDocument();
} );

test( 'after the first day, shows only while the source domain is not primary, for 30 days', async () => {
	mockPreferences();
	const { unmount } = await renderLoaded( <Harness site={ completedSite( { hoursAgo: 48 } ) } /> );
	await waitFor( () => expect( screen.getByText( 'Your site is ready' ) ).toBeInTheDocument() );
	unmount();

	mockPreferences();
	const { unmount: unmountPrimary } = await renderLoaded(
		<Harness site={ completedSite( { hoursAgo: 48, url: 'https://example.com' } ) } />
	);
	await waitFor( () => expect( screen.getByText( 'No notice' ) ).toBeInTheDocument() );
	unmountPrimary();

	mockPreferences();
	await renderLoaded( <Harness site={ completedSite( { hoursAgo: 31 * 24 } ) } /> );
	await waitFor( () => expect( screen.getByText( 'No notice' ) ).toBeInTheDocument() );
} );

// The Overview stays mounted when switching sites.
function SiteSwitcher() {
	const [ id, setId ] = useState( siteId );
	return (
		<>
			<button onClick={ () => setId( id === siteId ? 456 : siteId ) }>Switch site</button>
			<Harness site={ completedSite( { hoursAgo: 1, id } ) } />
		</>
	);
}

test( 'a dismissal is saved for that site only', async () => {
	const user = userEvent.setup();
	const scope = mockPreferences();
	// The app-wide client, which the preference mutation writes the dismissal to.
	await renderLoaded( <SiteSwitcher />, { queryClient } );

	await waitFor( () => expect( screen.getByText( 'Your site is ready' ) ).toBeInTheDocument() );
	await user.click( screen.getByRole( 'button', { name: 'Dismiss' } ) );
	expect( screen.queryByText( 'Your site is ready' ) ).not.toBeInTheDocument();
	await waitFor( () => expect( scope.isDone() ).toBe( true ) );

	await user.click( screen.getByRole( 'button', { name: 'Switch site' } ) );
	expect( screen.getByText( 'Your site is ready' ) ).toBeInTheDocument();

	await user.click( screen.getByRole( 'button', { name: 'Switch site' } ) );
	expect( screen.getByText( 'No notice' ) ).toBeInTheDocument();
} );

test( 'asks for the migration survey once per migration, even on a later visit', async () => {
	const invokeEvent = vi.fn();
	Object.assign( window, { _sva: { invokeEvent } } );

	mockPreferences();
	const { unmount } = await renderLoaded( <Harness site={ completedSite( { hoursAgo: 1 } ) } /> );
	await waitFor( () => expect( screen.getByText( 'Your site is ready' ) ).toBeVisible() );
	expect( invokeEvent ).toHaveBeenCalledTimes( 1 );
	expect( invokeEvent ).toHaveBeenCalledWith( 'migrationCompleted' );
	unmount();

	mockPreferences();
	const { unmount: unmountAgain } = await renderLoaded(
		<Harness site={ completedSite( { hoursAgo: 1 } ) } />
	);
	await waitFor( () => expect( screen.getByText( 'Your site is ready' ) ).toBeVisible() );
	expect( invokeEvent ).toHaveBeenCalledTimes( 1 );
	unmountAgain();

	// A later migration into the same site asks again.
	mockPreferences();
	await renderLoaded( <Harness site={ completedSite( { hoursAgo: 0.5 } ) } /> );
	await waitFor( () => expect( screen.getByText( 'Your site is ready' ) ).toBeVisible() );
	expect( invokeEvent ).toHaveBeenCalledTimes( 2 );
} );

test( 'confirms a static site import, offering a domain when its source has none to connect', async () => {
	const invokeEvent = vi.fn();
	Object.assign( window, { _sva: { invokeEvent } } );

	mockPreferences();
	const site = completedSite( { hoursAgo: 1 } );
	await renderLoaded(
		<Harness
			site={
				{
					...site,
					site_migration: {
						...site.site_migration,
						type: 'static-import',
						source_domain: 'example.wixsite.com',
						source_domain_connectable: false,
					},
				} as Site
			}
		/>
	);

	await waitFor( () => expect( screen.getByText( 'Your site is ready' ) ).toBeVisible() );
	expect(
		screen.getByText(
			'We’ve copied over example.wixsite.com. Choose a domain name so visitors can find this new site.'
		)
	).toBeVisible();
	expect( screen.getByRole( 'link', { name: 'Get a domain' } ) ).toBeVisible();
	// The survey asks about WordPress migrations.
	expect( invokeEvent ).not.toHaveBeenCalled();
} );
