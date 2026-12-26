/**
 * @vitest-environment jsdom
 */

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Provider } from 'react-redux';
import { combineReducers, createStore } from 'redux';
import {
	Plan,
	SubscribersStepContent,
} from 'calypso/data/paid-newsletter/use-paid-newsletter-query';
import { MEMBERSHIPS_PRODUCTS_RECEIVE } from 'calypso/state/action-types';
import memberships from 'calypso/state/memberships/reducer';
import MapPlans from '../map-plans';
import type { SiteDetails } from '@automattic/data-stores';

const monthlyPlan: Plan = {
	active_subscriptions: 3,
	is_active: true,
	name: 'Monthly Supporter',
	plan_amount_decimal: 500,
	plan_currency: 'usd',
	plan_id: 'price_monthly',
	plan_interval: 'month',
	product_id: 'prod_monthly',
};

function renderMapPlans(
	content: Partial< SubscribersStepContent > = {},
	{
		queryClient = new QueryClient(),
		store = createStore( combineReducers( { memberships } ) ),
	} = {}
) {
	const utils = render(
		<Provider store={ store }>
			<QueryClientProvider client={ queryClient }>
				<MapPlans
					cardData={
						{
							is_connected_stripe: true,
							account_display: 'Test Stripe',
							available_tiers: [],
							map_plans: {},
							meta: { email_count: '5', paid_subscribers_count: '0' },
							...content,
						} as SubscribersStepContent
					}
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
	);

	return { ...utils, store };
}

describe( '<MapPlans>', () => {
	it( 'shows an error message instead of plan mapping when cardData.plans is missing', () => {
		const { container } = renderMapPlans();

		expect( screen.getByRole( 'heading', { level: 2, name: 'Paid subscribers' } ) ).toBeVisible();
		expect(
			within( container ).getByText( 'We couldn’t load your Stripe plans. Please try again.' )
		).toBeVisible();
		expect( screen.getByRole( 'button', { name: 'Try again' } ) ).toBeVisible();
		expect( screen.queryByText( 'Existing Stripe plans' ) ).not.toBeInTheDocument();
		expect(
			screen.queryByRole( 'button', { name: 'Try a different Stripe account' } )
		).not.toBeInTheDocument();
	} );

	it( 'invalidates only this site and engine query when Try again is clicked', async () => {
		const user = userEvent.setup();
		const queryClient = new QueryClient();
		const targetKey = [ 'paid-newsletter-importer', 1, 'substack' ];
		const otherSiteKey = [ 'paid-newsletter-importer', 2, 'substack' ];
		const otherEngineKey = [ 'paid-newsletter-importer', 1, 'other' ];

		queryClient.setQueryData( targetKey, { current_step: 'subscribers' } );
		queryClient.setQueryData( otherSiteKey, { current_step: 'subscribers' } );
		queryClient.setQueryData( otherEngineKey, { current_step: 'subscribers' } );

		renderMapPlans( {}, { queryClient } );

		await user.click( screen.getByRole( 'button', { name: 'Try again' } ) );

		expect( queryClient.getQueryState( targetKey )?.isInvalidated ).toBe( true );
		expect( queryClient.getQueryState( otherSiteKey )?.isInvalidated ).toBe( false );
		expect( queryClient.getQueryState( otherEngineKey )?.isInvalidated ).toBe( false );
	} );

	it( 'disables Try again only while this site and engine query is fetching', async () => {
		const queryClient = new QueryClient();
		let resolveTargetFetch!: ( value: { current_step: string } ) => void;
		let resolveOtherSiteFetch!: ( value: { current_step: string } ) => void;
		let resolveOtherEngineFetch!: ( value: { current_step: string } ) => void;

		const targetFetch = queryClient.fetchQuery( {
			queryKey: [ 'paid-newsletter-importer', 1, 'substack' ],
			queryFn: () =>
				new Promise< { current_step: string } >( ( resolve ) => {
					resolveTargetFetch = resolve;
				} ),
		} );
		const otherSiteFetch = queryClient.fetchQuery( {
			queryKey: [ 'paid-newsletter-importer', 2, 'substack' ],
			queryFn: () =>
				new Promise< { current_step: string } >( ( resolve ) => {
					resolveOtherSiteFetch = resolve;
				} ),
		} );
		const otherEngineFetch = queryClient.fetchQuery( {
			queryKey: [ 'paid-newsletter-importer', 1, 'other' ],
			queryFn: () =>
				new Promise< { current_step: string } >( ( resolve ) => {
					resolveOtherEngineFetch = resolve;
				} ),
		} );

		try {
			renderMapPlans( {}, { queryClient } );

			const retryButton = screen.getByRole( 'button', { name: 'Try again' } );
			expect( retryButton ).toBeDisabled();

			await act( async () => {
				resolveTargetFetch( { current_step: 'subscribers' } );
				await targetFetch;
			} );

			await waitFor( () => {
				expect( retryButton ).toBeEnabled();
			} );
		} finally {
			await act( async () => {
				resolveTargetFetch( { current_step: 'subscribers' } );
				resolveOtherSiteFetch( { current_step: 'subscribers' } );
				resolveOtherEngineFetch( { current_step: 'subscribers' } );
				await Promise.all( [ targetFetch, otherSiteFetch, otherEngineFetch ] );
			} );
		}
	} );

	it( 'does not crash when products load while cardData.plans is missing', () => {
		const { container, store } = renderMapPlans();

		act( () => {
			store.dispatch( {
				type: MEMBERSHIPS_PRODUCTS_RECEIVE,
				siteId: 1,
				products: [ { ID: 101, renewal_schedule: '1 month' } ],
			} );
		} );

		expect(
			within( container ).getByText( 'We couldn’t load your Stripe plans. Please try again.' )
		).toBeVisible();
	} );

	it( 'renders the no-plans view when cardData.plans is an empty array', () => {
		const { container } = renderMapPlans( { plans: [] } );

		expect(
			within( container ).getByText(
				"We couldn't find any plans in your connected Stripe account."
			)
		).toBeVisible();
		expect(
			within( container ).queryByText( 'We couldn’t load your Stripe plans. Please try again.' )
		).not.toBeInTheDocument();
		expect( screen.queryByRole( 'button', { name: 'Try again' } ) ).not.toBeInTheDocument();
	} );

	it( 'renders the plan mapping view when cardData.plans contains plans', () => {
		const { container } = renderMapPlans( { plans: [ monthlyPlan ] } );

		expect( screen.getByText( 'Existing Stripe plans' ) ).toBeVisible();
		expect( screen.getByText( 'Monthly Supporter' ) ).toBeVisible();
		expect(
			within( container ).queryByText( 'We couldn’t load your Stripe plans. Please try again.' )
		).not.toBeInTheDocument();
	} );
} );
