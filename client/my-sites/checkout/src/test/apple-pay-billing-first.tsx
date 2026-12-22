/**
 * @vitest-environment jsdom
 */
import {
	CheckoutProvider,
	CheckoutStepGroup,
	makeSuccessResponse,
} from '@automattic/composite-checkout';
import { getEmptyResponseCart } from '@automattic/shopping-cart';
import { act, render, screen } from '@testing-library/react';
import { vi } from 'vitest';
import ApplePayBillingFirst from '../components/apple-pay-billing-first';
import { contactDetailsStore, resetCheckoutStores } from '../lib/checkout-stores';
import type { PaymentMethod } from '@automattic/composite-checkout';
import type { CountryListItem } from '@automattic/wpcom-checkout';
import type { ExpressCheckoutElementProps } from '@stripe/react-stripe-js';
import type { Stripe, StripeExpressCheckoutElementConfirmEvent } from '@stripe/stripe-js';
import type { ReactNode } from 'react';

const mocks = vi.hoisted( () => ( {
	element: undefined as unknown,
	updateLocation: vi.fn( async () => ( {} ) ),
	createPaymentMethod: vi.fn(),
} ) );

vi.mock( '@automattic/shopping-cart', async () => ( {
	...( await vi.importActual< typeof import( '@automattic/shopping-cart' ) >(
		'@automattic/shopping-cart'
	) ),
	useShoppingCart: () => ( {
		responseCart: {
			...getEmptyResponseCart(),
			currency: 'USD',
			total_cost_integer: 11000,
			total_tax_integer: 1000,
		},
		updateLocation: mocks.updateLocation,
	} ),
} ) );

vi.mock( '../hooks/use-checkout-host', () => ( { useCheckoutCartKey: () => 'no-site' } ) );

vi.mock( '@stripe/react-stripe-js', () => {
	const stripe = { createPaymentMethod: mocks.createPaymentMethod };
	const elements = { submit: async () => ( {} ) };
	return {
		Elements: ( { children }: { children: ReactNode } ) => children,
		ExpressCheckoutElement: ( props: unknown ) => {
			mocks.element = props;
			return null;
		},
		useStripe: () => stripe,
		useElements: () => elements,
	};
} );

const applePay: PaymentMethod = {
	id: 'apple-pay',
	paymentProcessorId: 'apple-pay',
	label: <span>Apple Pay</span>,
	submitButton: <button>Apple Pay</button>,
	inactiveContent: <span>Apple Pay</span>,
	getAriaLabel: () => 'Apple Pay',
};

const countries: CountryListItem[] = [
	{ code: 'US', name: 'United States', has_postal_codes: true, vat_supported: false },
];

const authorize = ( address: Record< string, string > ) =>
	act( async () => {
		await ( mocks.element as ExpressCheckoutElementProps ).onConfirm( {
			billingDetails: { name: 'Test Buyer', address },
			paymentFailed: vi.fn(),
		} as unknown as StripeExpressCheckoutElementConfirmEvent );
	} );

function renderComponent() {
	const processor = vi.fn( async () => makeSuccessResponse( {} ) );
	render(
		<CheckoutProvider
			paymentMethods={ [ applePay ] }
			paymentProcessors={ { 'apple-pay': processor } }
		>
			<CheckoutStepGroup>
				<ApplePayBillingFirst
					stripe={ {} as Stripe }
					stripeConfiguration={ {
						processor_id: 'stripe_ie',
						public_key: 'pk_test',
						js_url: 'https://js.stripe.com/v3/',
					} }
					countriesList={ countries }
				/>
			</CheckoutStepGroup>
		</CheckoutProvider>
	);
	return processor;
}

beforeEach( () => {
	resetCheckoutStores();
	mocks.updateLocation.mockClear();
	mocks.createPaymentMethod.mockReset().mockResolvedValue( {
		paymentMethod: { id: 'pm_123', billing_details: {} },
	} );
} );

it( 'updates tax from the Apple Pay address and charges only once the total is confirmed', async () => {
	const processor = renderComponent();

	await authorize( { country: 'US', postal_code: '10001' } );

	expect( contactDetailsStore.get().postalCode?.value ).toBe( '10001' );
	expect( mocks.updateLocation ).toHaveBeenCalledWith(
		expect.objectContaining( { countryCode: 'US', postalCode: '10001' } )
	);
	expect( processor ).not.toHaveBeenCalled();

	await act( async () => screen.getByRole( 'button', { name: 'Pay $110.00' } ).click() );

	expect( processor ).toHaveBeenCalledWith(
		expect.objectContaining( { paymentMethodToken: 'pm_123', name: 'Test Buyer' } )
	);
} );

it( 'does not offer to pay when Apple Pay leaves out the postal code', async () => {
	renderComponent();

	await authorize( { country: 'US' } );

	expect( mocks.updateLocation ).not.toHaveBeenCalled();
	expect( screen.queryByRole( 'button', { name: /^Pay/ } ) ).toBeNull();
} );
