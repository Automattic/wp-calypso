/**
 * @vitest-environment jsdom
 */
import { createRouter } from '@tanstack/react-router';
import { screen } from '@testing-library/react';
import nock from 'nock';
import { APP_CONTEXT_DEFAULT_CONFIG } from '../../../../../../app/context';
import { rootRoute } from '../../../../../../app/router/root';
import { render } from '../../../../../../test-utils';
import { createMeRoutes } from '../../../../tree';
import BillingMonetizeSubscriptionsScreen from '../index';

const API_BASE = 'https://public-api.wordpress.com';

// The page links to routes whose paths only resolve once a router builds the
// real route tree. The router is never navigated.
beforeAll( () => {
	createRouter( {
		routeTree: rootRoute.addChildren( createMeRoutes( APP_CONTEXT_DEFAULT_CONFIG ) ),
		context: { config: APP_CONTEXT_DEFAULT_CONFIG },
	} );
} );

describe( '<BillingMonetizeSubscriptionsScreen>', () => {
	test( 'does not show the empty state when the request fails', async () => {
		nock( API_BASE )
			.get( '/rest/v1.1/me/memberships/subscriptions' )
			.query( true )
			.reply( 500, {} );

		render( <BillingMonetizeSubscriptionsScreen /> );

		expect( await screen.findByText( 'No results' ) ).toBeVisible();
		expect( screen.getByRole( 'searchbox', { name: 'Search' } ) ).toBeVisible();
		expect(
			screen.queryByRole( 'heading', { name: 'No memberships or donations yet' } )
		).not.toBeInTheDocument();
	} );
} );
