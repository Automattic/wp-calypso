/**
 * @vitest-environment jsdom
 */
import { productsQuery } from '@automattic/api-queries';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { planWithoutDomain } from '../../../test/util';
import {
	getExtraPrice,
	getPlanExtras,
	getSupportValue,
	PlanExtras,
	PlanExtrasSaving,
} from '../cart-cards/plan-extras';
import type { Product } from '@automattic/api-core';

const PRICES: Record< string, number > = {
	jetpack_scan_monthly: 1495,
	jetpack_scan: 11940,
	jetpack_scan_bi_yearly: 19104,
	jetpack_anti_spam: 11940,
	jetpack_search: 10000,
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

describe( 'getExtraPrice', () => {
	it.each( [
		[ 1, 1495 ],
		[ 12, 11940 ],
		[ 24, 19104 ],
		[ 36, 19104 + 11940 ],
	] )( 'prices %i months at the longest terms it is sold for', ( months, price ) => {
		expect( getExtraPrice( 'security', months, 'USD', getProducts() ) ).toBe( price );
	} );

	it( 'has no price in another currency, or without the product', () => {
		expect( getExtraPrice( 'security', 12, 'EUR', getProducts() ) ).toBeNull();
		expect( getExtraPrice( 'backups', 12, 'USD', getProducts() ) ).toBeNull();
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

describe( 'getSupportValue', () => {
	it( 'follows the term, in dollars only', () => {
		expect( getSupportValue( 1, 'USD' ) ).toBe( 2500 );
		expect( getSupportValue( 24, 'USD' ) ).toBe( 60000 );
		expect( getSupportValue( 24, 'EUR' ) ).toBeNull();
	} );
} );

describe( 'PlanExtras', () => {
	it( 'totals what the extras cost on their own', () => {
		renderExtras( getProducts() );
		expect( screen.getAllByRole( 'listitem' ) ).toHaveLength( 3 );
		expect( screen.getByText( 'You save $338.80' ) ).toBeInTheDocument();
	} );

	it( 'counts premium support from Premium up, where it has a value', () => {
		const premium = { product_slug: 'value_bundle' };
		const { unmount } = renderExtras( getProducts(), premium );
		expect( screen.getByText( 'Premium support' ) ).toBeInTheDocument();
		expect( screen.getByText( 'You save $738.80' ) ).toBeInTheDocument();
		unmount();
		renderExtras( getProducts( 'EUR' ), { ...premium, currency: 'EUR' } );
		expect( screen.getAllByRole( 'listitem' ) ).toHaveLength( 4 );
		expect( screen.queryByText( 'Premium support' ) ).toBeNull();
	} );

	it( 'leaves the order’s own saving when a price is missing or in another currency', () => {
		const { jetpack_search: _search, ...withoutSearch } = getProducts();
		for ( const products of [ withoutSearch, getProducts( 'EUR' ) ] ) {
			const { container, unmount } = renderExtras( products );
			expect( container ).toHaveTextContent( /^The order's own saving$/ );
			unmount();
		}
	} );
} );
