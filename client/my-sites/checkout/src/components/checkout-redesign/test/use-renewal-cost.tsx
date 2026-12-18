/**
 * @vitest-environment jsdom
 */
import { renderHook } from '@testing-library/react';
import { vi } from 'vitest';
import { domainProduct, planWithoutDomain } from '../../../test/util';
import { CheckoutRedesignIdeasContext } from '../ideas-context';
import { getRenewals } from '../summary-renewals';
import { useRenewalCost } from '../use-renewal-cost';
import { getCheckoutRedesignIdeas } from '../variant';
import type { CheckoutRedesignVariant } from '../variant';
import type { ResponseCartProduct } from '@automattic/shopping-cart';

const host = vi.hoisted( () => ( { cartKey: 'no-user' as 'no-user' | number } ) );
vi.mock( 'calypso/my-sites/checkout/src/hooks/use-checkout-host', () => ( {
	useCheckoutCartKey: () => host.cartKey,
} ) );

// As the server sends it signed out: three years of Personal at the first
// term's price, and the regular price only in the plan's terms.
const plan: ResponseCartProduct = {
	...planWithoutDomain,
	product_id: 1049,
	product_slug: 'personal-bundle-3y',
	months_per_bill_period: 36,
	item_original_cost_integer: 9900,
	item_subtotal_integer: 9900,
	product_variants: [
		[ 1009, 'personal-bundle', 12, 4800, 6000 ] as const,
		[ 1049, 'personal-bundle-3y', 36, 9900, 12600 ] as const,
	].map( ( [ id, slug, months, price, regular ] ) => ( {
		product_id: id,
		product_slug: slug,
		bill_period_in_months: months,
		currency: 'USD',
		price_integer: price,
		price_before_discounts_integer: regular,
		introductory_offer_discount_integer: regular - price,
		introductory_offer_terms: { interval_unit: 'year', interval_count: months / 12 },
	} ) ),
};

const costIn = ( variant: CheckoutRedesignVariant ) =>
	renderHook( () => useRenewalCost(), {
		wrapper: ( { children } ) => (
			<CheckoutRedesignIdeasContext.Provider value={ getCheckoutRedesignIdeas( variant ) }>
				{ children }
			</CheckoutRedesignIdeasContext.Provider>
		),
	} ).result.current;

describe( 'useRenewalCost', () => {
	it( 'renews a signup’s plan at its regular price, not the first term’s', () => {
		const getCost = costIn( 'single_page_signup' );
		expect( getCost( plan ) ).toBe( 12600 );
		const [ renewal ] = getRenewals( [ plan ], new Date( 2026, 11, 14 ), false, getCost );
		expect( renewal.amount ).toBe( 12600 );
		const [ withTax ] = getRenewals(
			[ { ...plan, item_tax_rate: 0.1 } ],
			new Date( 2026, 11, 14 ),
			true,
			getCost
		);
		expect( withTax.amount ).toBe( 13860 );
	} );

	it( 'leaves domains, renewals and plans without terms at the cart’s price', () => {
		const getCost = costIn( 'single_page_signup' );
		const domain = { ...domainProduct, item_original_cost_integer: 1300 };
		expect( getCost( domain ) ).toBe( 1300 );
		expect( getCost( { ...plan, is_renewal: true } ) ).toBe( 9900 );
		expect( getCost( { ...plan, product_variants: [] } ) ).toBe( 9900 );
	} );

	it( 'reads the cart’s line item for a site the buyer has', () => {
		host.cartKey = 123;
		const getCost = costIn( 'single_page_signup' );
		host.cartKey = 'no-user';
		expect( getCost( plan ) ).toBe( 9900 );
	} );

	it.each( [ 'control', 'faster_to_pay', 'price_clarity' ] as const )(
		'reads the cart’s line item in %s',
		( variant ) => {
			expect( costIn( variant )( plan ) ).toBe( 9900 );
		}
	);
} );
