/**
 * @vitest-environment jsdom
 */
import { createRouter } from '@tanstack/react-router';
import { screen } from '@testing-library/react';
import nock from 'nock';
import { APP_CONTEXT_DEFAULT_CONFIG } from '../../../../../app/context';
import { rootRoute } from '../../../../../app/router/root';
import { render } from '../../../../../test-utils';
import { createPluginsRoutes } from '../../../tree';
import PluginsScheduledUpdatesScreen from '../index';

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
	nock( API_BASE )
		.get( '/rest/v1.2/me/sites' )
		.query( true )
		.reply( 200, { sites: [ site ], total: 1 } );
	nock( API_BASE )
		.get( /\/sites\/1\/plugins/ )
		.query( true )
		.reply( 200, [] );
}

describe( '<PluginsScheduledUpdatesScreen>', () => {
	test( 'does not show the empty state when the sites fail to load', async () => {
		nock( API_BASE ).get( '/rest/v1.2/me/sites' ).query( true ).reply( 500, {} );
		const schedulesScope = nock( API_BASE )
			.get( '/wpcom/v2/hosting/update-schedules' )
			.query( true )
			.reply( 200, {} );

		render( <PluginsScheduledUpdatesScreen /> );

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

		render( <PluginsScheduledUpdatesScreen /> );

		expect( await screen.findByText( 'No results' ) ).toBeVisible();
		expect( screen.getByRole( 'searchbox', { name: 'Search' } ) ).toBeVisible();
		expect( screen.getByRole( 'link', { name: 'New schedule' } ) ).toBeVisible();
		expect(
			screen.queryByRole( 'heading', { name: 'Choose when your plugins update' } )
		).not.toBeInTheDocument();
	} );
} );
