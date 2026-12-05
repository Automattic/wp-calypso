/**
 * @vitest-environment jsdom
 */
// @ts-nocheck - TODO: Fix TypeScript issues
import { render, screen, waitFor } from '@testing-library/react';
import { vi } from 'vitest';
import { isMarketplaceProduct } from 'calypso/state/products-list/selectors';
import { getPlansBySiteId } from 'calypso/state/sites/plans/selectors/get-plans-by-site';
import { resetCheckoutStores } from '../lib/checkout-stores';
import {
	mockSetCartEndpointWith,
	getActivePersonalPlanDataForType,
	countryList,
	getBasicCart,
	mockMatchMediaOnWindow,
	mockGetPaymentMethodsEndpoint,
	mockLogStashEndpoint,
	mockPayPalConfigurationEndpoint,
	mockGetVatInfoEndpoint,
	mockGetSiteDomainsEndpoint,
	mockGetSupportedCountriesEndpoint,
} from './util';
import { MockCheckout } from './util/mock-checkout';

/* eslint-disable vitest/no-conditional-expect */

// `create-calypso-config` reads this at call time, so it is the one way to turn a
// flag on for a single test: the module's own config object isn't reachable from
// here, and `enable()` no-ops while it has no `features`.
async function withFeatureFlags( flags: string[], run: () => Promise< void > ) {
	const previous = process.env.ACTIVE_FEATURE_FLAGS;
	process.env.ACTIVE_FEATURE_FLAGS = [ ...flags, ...( previous?.split( ',' ) ?? [] ) ].join( ',' );
	try {
		await run();
	} finally {
		if ( previous === undefined ) {
			delete process.env.ACTIVE_FEATURE_FLAGS;
		} else {
			process.env.ACTIVE_FEATURE_FLAGS = previous;
		}
	}
}

vi.mock( 'calypso/state/sites/plans/selectors/get-plans-by-site' );
vi.mock( 'calypso/lib/analytics/utils/refresh-country-code-cookie-gdpr' );
vi.mock( 'calypso/state/products-list/selectors/is-marketplace-product' );
vi.mock( 'calypso/lib/navigate' );

describe( 'Checkout payment methods list', () => {
	const initialCart = getBasicCart();

	const mockSetCartEndpoint = mockSetCartEndpointWith( {
		currency: initialCart.currency,
		locale: initialCart.locale,
	} );

	beforeEach( () => {
		resetCheckoutStores();
		vi.clearAllMocks();
		getPlansBySiteId.mockImplementation( () => ( {
			data: getActivePersonalPlanDataForType( 'yearly' ),
		} ) );
		mockGetSiteDomainsEndpoint( [] );
		isMarketplaceProduct.mockImplementation( () => false );

		mockGetPaymentMethodsEndpoint( [] );
		mockLogStashEndpoint();
		mockPayPalConfigurationEndpoint();
		mockGetVatInfoEndpoint( {} );
		mockGetSupportedCountriesEndpoint( countryList );
		mockMatchMediaOnWindow();
	} );

	it( 'renders the paypal payment method option', async () => {
		render( <MockCheckout initialCart={ initialCart } setCart={ mockSetCartEndpoint } /> );
		await waitFor( () => {
			expect( screen.getByText( 'PayPal' ) ).toBeInTheDocument();
		} );
	} );

	it( 'renders the gopay payment method option', async () => {
		await withFeatureFlags( [ 'checkout/stripe-gopay', 'upgrades/redirect-payments' ], async () => {
			render( <MockCheckout initialCart={ initialCart } setCart={ mockSetCartEndpoint } /> );
			await waitFor( () => {
				// The logo renders its own "GoPay" text node, so there is more than one match.
				expect( screen.getAllByText( 'GoPay' ).length ).toBeGreaterThan( 0 );
			} );
		} );
	} );

	it( 'does not render the full credits payment method option when no credits are available', async () => {
		render( <MockCheckout initialCart={ initialCart } setCart={ mockSetCartEndpoint } /> );
		await waitFor( () => {
			expect( screen.queryByText( /WordPress.com Credits:/ ) ).not.toBeInTheDocument();
		} );
	} );

	it( 'does not render the full credits payment method option when partial credits are available', async () => {
		const cartChanges = { credits_integer: 15400 };
		render(
			<MockCheckout
				initialCart={ initialCart }
				setCart={ mockSetCartEndpoint }
				cartChanges={ cartChanges }
			/>
		);
		await waitFor( () => {
			expect( screen.queryByText( /WordPress.com Credits:/ ) ).not.toBeInTheDocument();
		} );
	} );

	it( 'renders the paypal payment method option when partial credits are available', async () => {
		const cartChanges = { credits_integer: 15400 };
		render(
			<MockCheckout
				initialCart={ initialCart }
				setCart={ mockSetCartEndpoint }
				cartChanges={ cartChanges }
			/>
		);
		await waitFor( () => {
			expect( screen.getByText( 'PayPal' ) ).toBeInTheDocument();
		} );
	} );

	it( 'renders the full credits payment method option when full credits are available', async () => {
		const cartChanges = {
			credits_integer: 15600,
			total_tax_integer: 0,
			total_cost_integer: 0,
		};
		render(
			<MockCheckout
				initialCart={ initialCart }
				setCart={ mockSetCartEndpoint }
				cartChanges={ cartChanges }
			/>
		);
		await waitFor( () => {
			expect( screen.getByText( 'Assign a payment method later' ) ).toBeInTheDocument();
		} );
	} );

	it( 'renders the full credits payment method option when a coupon has made the purchase free for a one-time purchase', async () => {
		const cartChanges = {
			coupon: 'FREE',
			sub_total_integer: 0,
			credits_integer: 0,
			total_tax_integer: 0,
			total_cost_integer: 0,
			products: [
				{
					...initialCart.products[ 0 ],
					is_one_time_purchase: true,
				},
			],
		};
		render(
			<MockCheckout
				initialCart={ initialCart }
				setCart={ mockSetCartEndpoint }
				cartChanges={ cartChanges }
			/>
		);
		await waitFor( () => {
			expect( screen.getByText( 'Free Purchase' ) ).toBeInTheDocument();
		} );
	} );

	it( 'renders the full credits payment method option when full credits are available for a one-time purchase', async () => {
		const cartChanges = {
			credits_integer: 15600,
			total_tax_integer: 0,
			total_cost_integer: 0,
			products: [
				{
					...initialCart.products[ 0 ],
					is_one_time_purchase: true,
				},
			],
		};
		render(
			<MockCheckout
				initialCart={ initialCart }
				setCart={ mockSetCartEndpoint }
				cartChanges={ cartChanges }
			/>
		);
		await waitFor( () => {
			expect( screen.getByText( /WordPress.com Credits/ ) ).toBeInTheDocument();
		} );
	} );

	it( 'renders the full credits payment method option when full credits are available for a renewal with a saved payment method', async () => {
		const cartChanges = {
			credits_integer: 15600,
			total_tax_integer: 0,
			total_cost_integer: 0,
			products: [
				{
					...initialCart.products[ 0 ],
					is_renewal: true,
					is_renewal_and_will_auto_renew: true,
				},
			],
		};
		render(
			<MockCheckout
				initialCart={ initialCart }
				setCart={ mockSetCartEndpoint }
				cartChanges={ cartChanges }
			/>
		);
		await waitFor( () => {
			expect( screen.getByText( /WordPress.com Credits/ ) ).toBeInTheDocument();
		} );
	} );

	it( 'renders the full credits payment method option when full credits are available for a renewal without a saved payment method', async () => {
		const cartChanges = {
			credits_integer: 15600,
			total_tax_integer: 0,
			total_cost_integer: 0,
			products: [
				{
					...initialCart.products[ 0 ],
					is_renewal: true,
					is_renewal_and_will_auto_renew: false,
				},
			],
		};
		render(
			<MockCheckout
				initialCart={ initialCart }
				setCart={ mockSetCartEndpoint }
				cartChanges={ cartChanges }
			/>
		);
		await waitFor( () => {
			expect( screen.getByText( 'Assign a payment method later' ) ).toBeInTheDocument();
		} );
	} );

	it( 'does not render the other payment method options when full credits are available', async () => {
		const cartChanges = {
			credits_integer: 15600,
			total_tax_integer: 0,
			total_cost_integer: 0,
		};
		render(
			<MockCheckout
				initialCart={ initialCart }
				setCart={ mockSetCartEndpoint }
				cartChanges={ cartChanges }
			/>
		);
		await waitFor( () => {
			expect( screen.queryByText( 'PayPal' ) ).not.toBeInTheDocument();
		} );
	} );

	it( 'does not render the free payment method option when the purchase is not free', async () => {
		render( <MockCheckout initialCart={ initialCart } setCart={ mockSetCartEndpoint } /> );
		await waitFor( () => {
			expect( screen.queryByText( 'Free Purchase' ) ).not.toBeInTheDocument();
			expect( screen.queryByText( 'Assign a payment method later' ) ).not.toBeInTheDocument();
		} );
	} );

	it( 'does not render the paypal payment method option when the purchase is free', async () => {
		const cartChanges = { total_cost_integer: 0 };
		render(
			<MockCheckout
				initialCart={ initialCart }
				setCart={ mockSetCartEndpoint }
				cartChanges={ cartChanges }
			/>
		);
		await waitFor( () => {
			expect( screen.queryByText( 'PayPal' ) ).not.toBeInTheDocument();
		} );
	} );

	it( 'does not render the full credits payment method option when full credits are available but the purchase is free', async () => {
		const cartChanges = {
			total_tax_integer: 0,
			total_cost_integer: 0,
			credits_integer: 15600,
		};
		render(
			<MockCheckout
				initialCart={ initialCart }
				setCart={ mockSetCartEndpoint }
				cartChanges={ cartChanges }
			/>
		);
		await waitFor( () => {
			expect( screen.queryByText( /WordPress.com Credits:/ ) ).not.toBeInTheDocument();
		} );
	} );

	it( 'renders the free payment method option when the purchase is free', async () => {
		const cartChanges = { total_cost_integer: 0 };
		render(
			<MockCheckout
				initialCart={ initialCart }
				setCart={ mockSetCartEndpoint }
				cartChanges={ cartChanges }
			/>
		);
		await waitFor( () => {
			expect( screen.getByText( 'Assign a payment method later' ) ).toBeInTheDocument();
		} );
	} );

	it( 'does not render the contact step when the purchase is free', async () => {
		const cartChanges = { total_cost_integer: 0 };
		render(
			<MockCheckout
				initialCart={ initialCart }
				setCart={ mockSetCartEndpoint }
				cartChanges={ cartChanges }
			/>
		);
		await waitFor( () => {
			expect(
				screen.queryByText( /Enter your (billing|contact) information/ )
			).not.toBeInTheDocument();
		} );
	} );
} );
