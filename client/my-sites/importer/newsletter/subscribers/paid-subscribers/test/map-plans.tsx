/** @vitest-environment jsdom */

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Provider } from 'react-redux';
import { combineReducers, createStore } from 'redux';
import { SubscribersStepContent } from 'calypso/data/paid-newsletter/use-paid-newsletter-query';
import { MEMBERSHIPS_PRODUCTS_RECEIVE } from 'calypso/state/action-types';
import memberships from 'calypso/state/memberships/reducer';
import MapPlans from '../map-plans';
import type { SiteDetails } from '@automattic/data-stores';

const ERROR_NOTICE = 'We couldn’t load your Stripe plans. Please try again.';
const QUERY_KEY = [ 'paid-newsletter-importer', 1, 'substack' ];

function renderMapPlans(
	content: Partial< SubscribersStepContent > = {},
	queryClient = new QueryClient()
) {
	const store = createStore( combineReducers( { memberships } ) );
	const cardData = { is_connected_stripe: true, ...content } as SubscribersStepContent;
	return {
		store,
		...render(
			<Provider store={ store }>
				<QueryClientProvider client={ queryClient }>
					<MapPlans
						cardData={ cardData }
						status="pending"
						selectedSite={ { ID: 1 } as SiteDetails }
						engine="substack"
						siteSlug="example.wordpress.com"
						setAutoFetchData={ () => {} }
						skipNextStep={ () => {} }
						onStartImport={ () => {} }
					/>
				</QueryClientProvider>
			</Provider>
		),
	};
}

describe( '<MapPlans>', () => {
	it( 'shows an error notice and invalidates only this importer query when plans is missing', async () => {
		const user = userEvent.setup();
		const queryClient = new QueryClient();
		const otherSiteKey = [ 'paid-newsletter-importer', 2, 'substack' ];
		const otherEngineKey = [ 'paid-newsletter-importer', 1, 'other' ];
		queryClient.setQueryData( QUERY_KEY, {} );
		queryClient.setQueryData( otherSiteKey, {} );
		queryClient.setQueryData( otherEngineKey, {} );

		const { container } = renderMapPlans( {}, queryClient );
		await user.click( screen.getByRole( 'button', { name: 'Try again' } ) );

		expect( within( container ).getByText( ERROR_NOTICE ) ).toBeVisible();
		expect( queryClient.getQueryState( QUERY_KEY )?.isInvalidated ).toBe( true );
		expect( queryClient.getQueryState( otherSiteKey )?.isInvalidated ).toBe( false );
		expect( queryClient.getQueryState( otherEngineKey )?.isInvalidated ).toBe( false );
	} );

	it( 'disables Try again while this importer query is fetching', () => {
		const queryClient = new QueryClient();
		void queryClient.fetchQuery( {
			queryKey: QUERY_KEY,
			queryFn: () => new Promise( () => {} ),
		} );

		renderMapPlans( {}, queryClient );

		expect( screen.getByRole( 'button', { name: 'Try again' } ) ).toBeDisabled();
	} );

	it( 'does not crash when products load while plans is missing', () => {
		const { container, store } = renderMapPlans();

		act( () => {
			store.dispatch( {
				type: MEMBERSHIPS_PRODUCTS_RECEIVE,
				siteId: 1,
				products: [ { ID: 101, renewal_schedule: '1 month' } ],
			} );
		} );

		expect( within( container ).getByText( ERROR_NOTICE ) ).toBeVisible();
	} );

	it( 'renders the no-plans view when plans is an empty array', () => {
		renderMapPlans( { plans: [] } );

		expect(
			screen.getByRole( 'button', { name: 'Try a different Stripe account' } )
		).toBeVisible();
	} );
} );
