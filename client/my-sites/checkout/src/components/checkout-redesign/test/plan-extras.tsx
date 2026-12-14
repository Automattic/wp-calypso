/**
 * @vitest-environment jsdom
 */
import { productsQuery } from '@automattic/api-queries';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { planWithoutDomain } from '../../../test/util';
import { getExtraPrice, getPlanExtras, PlanExtras } from '../cart-cards/plan-extras';
import type { Product } from '@automattic/api-core';

const PRICES: Record< string, number > = {
	jetpack_scan_monthly: 1495,
	jetpack_scan: 11940,
	jetpack_scan_bi_yearly: 19104,
	jetpack_anti_spam: 11940,
	jetpack_search: 10000,
};
const getProducts = ( currency = 'USD' ) =>
	Object.fromEntries(
		Object.entries( PRICES ).map( ( [ slug, cost ] ) => [
			slug,
			{ product_slug: slug, cost_smallest_unit: cost, currency_code: currency } as Product,
		] )
	);

function renderExtras( products: Record< string, Product > ) {
	const client = new QueryClient( {
		defaultOptions: { queries: { staleTime: Infinity, retry: false } },
	} );
	client.setQueryData( productsQuery( 'jetpack' ).queryKey, products );
	return render(
		<QueryClientProvider client={ client }>
			<PlanExtras
				product={ { ...planWithoutDomain, currency: 'USD', months_per_bill_period: 12 } }
			/>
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

describe( 'PlanExtras', () => {
	it( 'totals what the extras cost on their own', () => {
		renderExtras( getProducts() );
		expect( screen.getAllByRole( 'listitem' ) ).toHaveLength( 3 );
		expect( screen.getByText( '$338.80' ) ).toBeInTheDocument();
	} );

	it( 'shows nothing when a price is missing or in another currency', () => {
		const { jetpack_search: _search, ...withoutSearch } = getProducts();
		expect( renderExtras( withoutSearch ).container ).toBeEmptyDOMElement();
		expect( renderExtras( getProducts( 'EUR' ) ).container ).toBeEmptyDOMElement();
	} );
} );
