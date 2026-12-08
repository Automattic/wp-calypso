/**
 * @vitest-environment jsdom
 */
import { createRouter } from '@tanstack/react-router';
import { screen, waitFor } from '@testing-library/react';
import nock from 'nock';
import { APP_CONTEXT_DEFAULT_CONFIG } from '../../../../../app/context';
import { createPluginsRoutes } from '../../../../../app/router/plugins';
import { rootRoute } from '../../../../../app/router/root';
import { render } from '../../../../../test-utils';
import PluginsScheduledUpdates from '../index';

const API_BASE = 'https://public-api.wordpress.com';

const site = {
	ID: 1,
	name: 'Site A',
	slug: 'site-a.example',
	URL: 'https://site-a.example',
	site_migration: {},
};

// The header button and the rows link to routes whose paths only resolve once
// a router builds the real route tree. The router is never navigated.
beforeAll( () => {
	createRouter( {
		routeTree: rootRoute.addChildren( createPluginsRoutes() ),
		context: { config: APP_CONTEXT_DEFAULT_CONFIG },
	} );
} );

function mockSites() {
	const scope = nock( API_BASE )
		.get( '/rest/v1.2/me/sites' )
		.query( true )
		.reply( 200, { sites: [ site ], total: 1 } );
	nock( API_BASE )
		.get( /\/sites\/1\/plugins/ )
		.query( true )
		.reply( 200, [] );
	return scope;
}

// Hold the schedules request open until the returned function is called, so a
// test can check what the page shows while that request is still loading.
function mockSchedulesPending( response: object ) {
	let release: () => void = () => {};
	const gate = new Promise< void >( ( resolve ) => {
		release = resolve;
	} );
	nock( API_BASE )
		.get( '/wpcom/v2/hosting/update-schedules' )
		.query( true )
		.reply( 200, async () => {
			await gate;
			return response;
		} );
	return release;
}

describe( '<PluginsScheduledUpdates>', () => {
	test( 'does not show the empty state while the schedules are still loading', async () => {
		const sitesScope = mockSites();
		const release = mockSchedulesPending( {} );

		render( <PluginsScheduledUpdates /> );

		// The sites request finishes first: the schedules request is still open.
		expect( await screen.findByRole( 'searchbox', { name: 'Search' } ) ).toBeVisible();
		await waitFor( () => expect( sitesScope.isDone() ).toBe( true ) );
		expect(
			screen.queryByRole( 'heading', { name: 'Choose when your plugins update' } )
		).not.toBeInTheDocument();
		expect( screen.getByRole( 'link', { name: 'New schedule' } ) ).toBeVisible();

		release();

		expect(
			await screen.findByRole( 'heading', { name: 'Choose when your plugins update' } )
		).toBeVisible();
	} );

	test( 'does not show the empty state when the sites fail to load', async () => {
		nock( API_BASE ).get( '/rest/v1.2/me/sites' ).query( true ).reply( 500, {} );
		const schedulesScope = nock( API_BASE )
			.get( '/wpcom/v2/hosting/update-schedules' )
			.query( true )
			.reply( 200, {} );

		render( <PluginsScheduledUpdates /> );

		expect( await screen.findByText( 'No results' ) ).toBeVisible();
		expect( schedulesScope.isDone() ).toBe( true );
		expect( screen.getByRole( 'link', { name: 'New schedule' } ) ).toBeVisible();
		expect(
			screen.queryByRole( 'heading', { name: 'Choose when your plugins update' } )
		).not.toBeInTheDocument();
	} );

	test( 'does not show the empty state when the schedules fail to load', async () => {
		mockSites();
		nock( API_BASE ).get( '/wpcom/v2/hosting/update-schedules' ).query( true ).reply( 500, {} );

		render( <PluginsScheduledUpdates /> );

		expect( await screen.findByText( 'No results' ) ).toBeVisible();
		expect( screen.getByRole( 'searchbox', { name: 'Search' } ) ).toBeVisible();
		expect( screen.getByRole( 'link', { name: 'New schedule' } ) ).toBeVisible();
		expect(
			screen.queryByRole( 'heading', { name: 'Choose when your plugins update' } )
		).not.toBeInTheDocument();
		expect( screen.queryByText( 'No scheduled updates yet.' ) ).not.toBeInTheDocument();
	} );
} );
