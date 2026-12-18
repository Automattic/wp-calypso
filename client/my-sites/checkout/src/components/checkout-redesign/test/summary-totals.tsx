/**
 * @vitest-environment jsdom
 */
import { productsQuery } from '@automattic/api-queries';
import { getEmptyResponseCart } from '@automattic/shopping-cart';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { vi } from 'vitest';
import { planWithoutDomain } from '../../../test/util';
import { CheckoutRedesignIdeasContext } from '../ideas-context';
import { SummaryTotals } from '../summary-totals';
import { getCheckoutRedesignIdeas } from '../variant';
import type { CheckoutRedesignVariant } from '../variant';
import type { Product } from '@automattic/api-core';

const { cart, monthlyTotals } = vi.hoisted( () => ( {
	cart: { current: {} },
	monthlyTotals: { current: {} },
} ) );

vi.mock( '@automattic/shopping-cart', async ( importOriginal ) => ( {
	...( await importOriginal< typeof import( '@automattic/shopping-cart' ) >() ),
	useShoppingCart: () => ( { responseCart: cart.current, removeCoupon: vi.fn() } ),
} ) );
vi.mock( 'calypso/my-sites/checkout/src/hooks/use-checkout-host', () => ( {
	useCheckoutCartKey: () => 'no-user',
} ) );
vi.mock(
	'calypso/my-sites/checkout/utils/use-equivalent-monthly-totals',
	async ( importOriginal ) => ( {
		...( await importOriginal< object >() ),
		default: () => monthlyTotals.current,
	} )
);
vi.mock( '../cart-cards', () => ( { isNewPlan: () => true } ) );
vi.mock( '../summary-renewals', () => ( { SummaryRenewals: () => null } ) );
vi.mock( '../use-form-tax-location', () => ( { useIsTaxPending: () => false } ) );

// What the plan's extras come to for a year: $458.20.
const PRICES = {
	jetpack_scan: 11940,
	jetpack_anti_spam: 11940,
	jetpack_backup_t1_yearly: 11940,
	jetpack_stats_yearly: 10000,
};

function renderTotals( {
	variant = 'single_page_signup',
	monthlyTotal = 48000,
	extrasCurrency = 'USD',
}: {
	variant?: CheckoutRedesignVariant;
	monthlyTotal?: number;
	extrasCurrency?: string;
} = {} ) {
	cart.current = {
		...getEmptyResponseCart(),
		currency: 'USD',
		sub_total_integer: 30000,
		total_cost_integer: 30000,
		products: [
			{
				...planWithoutDomain,
				product_slug: 'business-bundle',
				currency: 'USD',
				months_per_bill_period: 12,
				item_original_subtotal_integer: 30000,
				item_subtotal_integer: 30000,
			},
		],
	};
	monthlyTotals.current = { 'business-bundle': monthlyTotal };
	const client = new QueryClient( {
		defaultOptions: { queries: { staleTime: Infinity, retry: false } },
	} );
	client.setQueryData(
		productsQuery( 'jetpack' ).queryKey,
		Object.fromEntries(
			Object.entries( PRICES ).map( ( [ slug, cost ] ) => [
				slug,
				{
					product_slug: slug,
					cost_smallest_unit: cost,
					currency_code: extrasCurrency,
				} as Product,
			] )
		)
	);
	render(
		<QueryClientProvider client={ client }>
			<CheckoutRedesignIdeasContext.Provider value={ getCheckoutRedesignIdeas( variant ) }>
				<SummaryTotals />
			</CheckoutRedesignIdeasContext.Provider>
		</QueryClientProvider>
	);
}

describe( 'SummaryTotals "You save"', () => {
	it( 'adds what the plan’s extras are worth in single-page signup', () => {
		renderTotals();
		expect( screen.getByText( 'You save $638.20 on this order' ) ).toBeInTheDocument();
		expect( screen.getByRole( 'tooltip' ) ).toHaveTextContent(
			/^Price reduction for yearly term\$180\.00Included with your plan\$458\.20$/
		);
	} );

	it( 'shows the extras’ value when the order has no other saving', () => {
		renderTotals( { monthlyTotal: 30000 } );
		expect( screen.getByText( 'You save $458.20 on this order' ) ).toBeInTheDocument();
	} );

	it( 'leaves them out when their prices are not in the cart’s currency', () => {
		renderTotals( { extrasCurrency: 'EUR' } );
		expect( screen.getByText( 'You save $180.00 on this order' ) ).toBeInTheDocument();
		expect( screen.queryByText( 'Included with your plan' ) ).not.toBeInTheDocument();
	} );

	it.each( [ 'faster_to_pay', 'price_clarity' ] as const )(
		'stays the order’s own saving in %s',
		( variant ) => {
			renderTotals( { variant } );
			expect( screen.getByText( 'You save $180.00 on this order' ) ).toBeInTheDocument();
			expect( screen.queryByText( 'Included with your plan' ) ).not.toBeInTheDocument();
		}
	);
} );
