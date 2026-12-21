/**
 * @vitest-environment jsdom
 */
import { isEnabled } from '@automattic/calypso-config';
import { renderHook } from '@testing-library/react';
import { vi } from 'vitest';
import useCreatePaymentMethods from '../use-create-payment-methods';
import type { StripeConfiguration } from '@automattic/calypso-stripe';
import type { Stripe } from '@stripe/stripe-js';

vi.mock( '@automattic/calypso-config', async () => {
	const actual = await vi.importActual< typeof import( '@automattic/calypso-config' ) >(
		'@automattic/calypso-config'
	);
	return { ...actual, isEnabled: vi.fn() };
} );

vi.mock( '@automattic/shopping-cart', async () => {
	const actual = await vi.importActual< typeof import( '@automattic/shopping-cart' ) >(
		'@automattic/shopping-cart'
	);
	return {
		...actual,
		useShoppingCart: () => ( {
			responseCart: { ...actual.getEmptyResponseCart(), currency: 'USD' },
		} ),
	};
} );

const stripe = {} as Stripe;
const stripeConfiguration: StripeConfiguration = {
	processor_id: 'stripe',
	public_key: 'pk_test_wallet',
	js_url: 'https://js.stripe.com/v3/',
};

function getMethodIds( currentTaxCountryCode = 'US' ) {
	const { result } = renderHook( () =>
		useCreatePaymentMethods( {
			cartKey: 'no-site',
			contactDetailsType: 'tax',
			currentTaxCountryCode,
			isStripeLoading: false,
			stripeLoadingError: undefined,
			stripeConfiguration,
			stripe,
			storedCards: [],
		} )
	);
	return result.current.map( ( method ) => method.id );
}

function setFlag( isOn: boolean ) {
	vi.mocked( isEnabled ).mockImplementation(
		( flag ) => flag === 'checkout/apple-pay-all-browsers' && isOn
	);
}

describe( 'useCreatePaymentMethods: Apple Pay', () => {
	afterEach( () => {
		vi.unstubAllGlobals();
	} );

	test( 'comes first when the flag is off', () => {
		setFlag( false );
		expect( getMethodIds().slice( 0, 2 ) ).toEqual( [ 'apple-pay', 'google-pay' ] );
	} );

	test( 'stays where it is in browsers with Apple’s own payment API', () => {
		setFlag( false );
		const idsWithoutFlag = getMethodIds();
		setFlag( true );
		vi.stubGlobal( 'ApplePaySession', class {} );
		expect( getMethodIds() ).toEqual( idsWithoutFlag );
	} );

	test.each( [ 'US', 'DE' ] )(
		'is offered once, after card and PayPal, in other browsers (%s)',
		( country ) => {
			setFlag( true );
			const ids = getMethodIds( country );
			expect( ids.filter( ( id ) => id === 'apple-pay' ) ).toHaveLength( 1 );
			expect( ids.indexOf( 'apple-pay' ) ).toBeGreaterThan( ids.indexOf( 'card' ) );
			expect( ids.indexOf( 'apple-pay' ) ).toBeGreaterThan( ids.indexOf( 'paypal-js' ) );
		}
	);
} );
