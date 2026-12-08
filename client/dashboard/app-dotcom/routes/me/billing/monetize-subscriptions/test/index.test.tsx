/**
 * @vitest-environment jsdom
 */
import { createRouter } from '@tanstack/react-router';
import { screen, waitFor } from '@testing-library/react';
import nock from 'nock';
import { APP_CONTEXT_DEFAULT_CONFIG } from '../../../../../../app/context';
import { createMeRoutes } from '../../../../../../app/router/me';
import { rootRoute } from '../../../../../../app/router/root';
import { render } from '../../../../../../test-utils';
import MonetizeSubscriptions from '../index';

const API_BASE = 'https://public-api.wordpress.com';

// The page links to routes whose paths only resolve once a router builds the
// real route tree. The router is never navigated.
beforeAll( () => {
	createRouter( {
		routeTree: rootRoute.addChildren( createMeRoutes( APP_CONTEXT_DEFAULT_CONFIG ) ),
		context: { config: APP_CONTEXT_DEFAULT_CONFIG },
	} );
} );

describe( '<MonetizeSubscriptions>', () => {
	test( 'does not show the empty state while the request is still loading', async () => {
		let release: () => void = () => {};
		const gate = new Promise< void >( ( resolve ) => {
			release = resolve;
		} );
		const scope = nock( API_BASE )
			.get( '/rest/v1.1/me/memberships/subscriptions' )
			.query( true )
			.reply( 200, async () => {
				await gate;
				return { subscriptions: [] };
			} );

		render( <MonetizeSubscriptions /> );

		// The request has reached the server and is held open.
		await waitFor( () => expect( scope.isDone() ).toBe( true ) );
		expect( screen.getByRole( 'searchbox', { name: 'Search' } ) ).toBeVisible();
		expect(
			screen.queryByRole( 'heading', { name: 'No memberships or donations yet' } )
		).not.toBeInTheDocument();

		release();

		expect(
			await screen.findByRole( 'heading', { name: 'No memberships or donations yet' } )
		).toBeVisible();
	} );

	test( 'does not show the empty state when the request fails', async () => {
		nock( API_BASE )
			.get( '/rest/v1.1/me/memberships/subscriptions' )
			.query( true )
			.reply( 500, {} );

		render( <MonetizeSubscriptions /> );

		expect( await screen.findByText( 'No results' ) ).toBeVisible();
		expect( screen.getByRole( 'searchbox', { name: 'Search' } ) ).toBeVisible();
		expect(
			screen.queryByRole( 'heading', { name: 'No memberships or donations yet' } )
		).not.toBeInTheDocument();
	} );
} );
