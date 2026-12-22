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
import WalletFirst from '../components/wallet-first';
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

const walletMethod = ( id: string ): PaymentMethod => ( {
	id,
	paymentProcessorId: id,
	label: <span>{ id }</span>,
	submitButton: <button>{ id }</button>,
	inactiveContent: <span>{ id }</span>,
	getAriaLabel: () => id,
} );

const countries: CountryListItem[] = [
	{ code: 'US', name: 'United States', has_postal_codes: true, vat_supported: false },
];

const authorize = ( address: Record< string, string >, expressPaymentType = 'apple_pay' ) =>
	act( async () => {
		await ( mocks.element as ExpressCheckoutElementProps ).onConfirm( {
			expressPaymentType,
			billingDetails: { name: 'Test Buyer', address },
			paymentFailed: vi.fn(),
		} as unknown as StripeExpressCheckoutElementConfirmEvent );
	} );

function renderComponent() {
	const processors = {
		'apple-pay': vi.fn( async () => makeSuccessResponse( {} ) ),
		'google-pay': vi.fn( async () => makeSuccessResponse( {} ) ),
	};
	render(
		<CheckoutProvider
			paymentMethods={ [ walletMethod( 'apple-pay' ), walletMethod( 'google-pay' ) ] }
			paymentProcessors={ processors }
		>
			<CheckoutStepGroup>
				<WalletFirst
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
	return processors;
}

beforeEach( () => {
	resetCheckoutStores();
	mocks.updateLocation.mockClear();
	mocks.createPaymentMethod.mockReset().mockResolvedValue( {
		paymentMethod: { id: 'pm_123', billing_details: {} },
	} );
} );

it.each( [
	[ 'apple-pay', 'apple_pay' ],
	[ 'google-pay', 'google_pay' ],
] as const )(
	'updates tax from the %s address and charges only once the total is confirmed',
	async ( wallet, expressPaymentType ) => {
		const processors = renderComponent();

		await authorize( { country: 'US', postal_code: '10001' }, expressPaymentType );

		expect( contactDetailsStore.get().postalCode?.value ).toBe( '10001' );
		expect( mocks.updateLocation ).toHaveBeenCalledWith(
			expect.objectContaining( { countryCode: 'US', postalCode: '10001' } )
		);
		expect( processors[ wallet ] ).not.toHaveBeenCalled();

		await act( async () => screen.getByRole( 'button', { name: 'Pay $110.00' } ).click() );

		expect( processors[ wallet ] ).toHaveBeenCalledWith(
			expect.objectContaining( { paymentMethodToken: 'pm_123', name: 'Test Buyer' } )
		);
	}
);

it( 'does not offer to pay when the wallet leaves out the postal code', async () => {
	renderComponent();

	await authorize( { country: 'US' } );

	expect( mocks.updateLocation ).not.toHaveBeenCalled();
	expect( screen.queryByRole( 'button', { name: /^Pay/ } ) ).toBeNull();
} );
