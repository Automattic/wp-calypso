/**
 * @vitest-environment jsdom
 */
import { productsQuery } from '@automattic/api-queries';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { planWithoutDomain } from '../../../test/util';
import {
	getPlanExtras,
	getYearlyPrice,
	PlanExtras,
	PlanExtrasSaving,
} from '../cart-cards/plan-extras';
import type { Product } from '@automattic/api-core';

const PRICES: Record< string, number > = {
	jetpack_scan: 11940,
	jetpack_anti_spam: 11940,
	jetpack_stats_yearly: 10000,
};
const getProducts = ( currency = 'USD' ) =>
	Object.fromEntries(
		Object.entries( PRICES ).map( ( [ slug, cost ] ) => [
			slug,
			{ product_slug: slug, cost_smallest_unit: cost, currency_code: currency } as Product,
		] )
	);

function renderExtras( products: Record< string, Product >, changes = {} ) {
	const client = new QueryClient( {
		defaultOptions: { queries: { staleTime: Infinity, retry: false } },
	} );
	client.setQueryData( productsQuery( 'jetpack' ).queryKey, products );
	const product = {
		...planWithoutDomain,
		currency: 'USD',
		months_per_bill_period: 12,
		...changes,
	};
	return render(
		<QueryClientProvider client={ client }>
			<PlanExtras product={ product } />
			<PlanExtrasSaving product={ product } fallback="The order's own saving" />
		</QueryClientProvider>
	);
}

describe( 'getYearlyPrice', () => {
	it( 'has no price in another currency, or without the product', () => {
		expect( getYearlyPrice( 'security', 'USD', getProducts() ) ).toBe( 11940 );
		expect( getYearlyPrice( 'security', 'EUR', getProducts() ) ).toBeNull();
		expect( getYearlyPrice( 'backups', 'USD', getProducts() ) ).toBeNull();
	} );
} );

describe( 'getPlanExtras', () => {
	it( 'lists backups only on the plans the pricing page is clear about', () => {
		expect( getPlanExtras( 'personal-bundle-3y' ) ).not.toContain( 'backups' );
		expect( getPlanExtras( 'value_bundle' ) ).not.toContain( 'backups' );
		expect( getPlanExtras( 'business-bundle' ) ).toContain( 'backups' );
		expect( getPlanExtras( 'ecommerce-bundle' ) ).toContain( 'backups' );
	} );
} );

describe( 'PlanExtras', () => {
	it( 'shows each price by the year, and their total', () => {
		renderExtras( getProducts() );
		expect( screen.getAllByRole( 'listitem' ) ).toHaveLength( 2 );
		expect( screen.getAllByText( '$119.40/yr' ) ).toHaveLength( 2 );
		expect( screen.getByText( 'You save $238.80' ) ).toBeInTheDocument();
	} );

	it.each( [
		[ 1, '$19.90' ],
		[ 24, '$477.60' ],
		[ 36, '$716.40' ],
	] )( 'totals %i months at the yearly price', ( months, total ) => {
		renderExtras( getProducts(), { months_per_bill_period: months } );
		expect( screen.getByText( `You save ${ total }` ) ).toBeInTheDocument();
	} );

	it( 'shows each price by the month for a monthly plan', () => {
		renderExtras( getProducts(), { months_per_bill_period: 1 } );
		expect( screen.getAllByText( '$9.95/mo' ) ).toHaveLength( 2 );
	} );

	it( 'lists premium support as included, worth nothing in the total', () => {
		renderExtras( getProducts(), { product_slug: 'value_bundle' } );
		expect( screen.getByText( 'Premium support' ).closest( 'li' ) ).toHaveTextContent(
			/^Premium supportIncluded$/
		);
		expect( screen.getByText( '$100/yr' ) ).toBeInTheDocument();
		expect( screen.getByText( 'You save $338.80' ) ).toBeInTheDocument();
	} );

	it( 'leaves the order’s own saving when a price is missing or in another currency', () => {
		const { jetpack_anti_spam: _antiSpam, ...withoutAntiSpam } = getProducts();
		for ( const products of [ withoutAntiSpam, getProducts( 'EUR' ) ] ) {
			const { container, unmount } = renderExtras( products );
			expect( container ).toHaveTextContent( /^The order's own saving$/ );
			unmount();
		}
	} );
} );
