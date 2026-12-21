/**
 * @vitest-environment jsdom
 */
import {
	CheckoutFormSubmit,
	CheckoutProvider,
	CheckoutStepGroup,
	makeErrorResponse,
	makeSuccessResponse,
	useArePaymentMethodsLoading,
	useAvailablePaymentMethodIds,
	usePaymentMethodId,
} from '@automattic/composite-checkout';
import { getEmptyResponseCart, getEmptyResponseCartProduct } from '@automattic/shopping-cart';
import { act, render, screen, waitFor } from '@testing-library/react';
import { vi } from 'vitest';
import { createApplePayExpressMethod } from '../payment-methods/apple-pay-express';
import type { StripeConfiguration } from '@automattic/calypso-stripe';
import type { PaymentMethod, PaymentProcessorResponse } from '@automattic/composite-checkout';
import type { ResponseCart } from '@automattic/shopping-cart';
import type { ExpressCheckoutElementProps } from '@stripe/react-stripe-js';
import type {
	Stripe,
	StripeElementsOptionsMode,
	StripeExpressCheckoutElementClickEvent,
	StripeExpressCheckoutElementConfirmEvent,
	StripeExpressCheckoutElementReadyEvent,
} from '@stripe/stripe-js';
import type { ReactNode } from 'react';

const mocks = vi.hoisted( () => ( {
	cart: undefined as unknown,
	element: undefined as unknown,
	elementsOptions: undefined as unknown,
	submit: vi.fn(),
	createPaymentMethod: vi.fn(),
	isSheetOpen: false,
} ) );

vi.mock( '@automattic/shopping-cart', async () => ( {
	...( await vi.importActual< typeof import( '@automattic/shopping-cart' ) >(
		'@automattic/shopping-cart'
	) ),
	useShoppingCart: () => ( { responseCart: mocks.cart } ),
} ) );

vi.mock( '@stripe/react-stripe-js', () => {
	const stripe = {
		// Stripe closes the sheet before this resolves, even with an error.
		createPaymentMethod: async ( options: unknown ) => {
			const result = await mocks.createPaymentMethod( options );
			mocks.isSheetOpen = false;
			return result;
		},
	};
	const elements = { submit: mocks.submit };
	return {
		Elements: ( { children, options }: { children: ReactNode; options: unknown } ) => {
			mocks.elementsOptions = options;
			return children;
		},
		ExpressCheckoutElement: ( props: unknown ) => {
			mocks.element = props;
			return <div data-testid="express-checkout-element" />;
		},
		useStripe: () => stripe,
		useElements: () => elements,
	};
} );

const stripeConfiguration: StripeConfiguration = {
	processor_id: 'stripe_ie',
	public_key: 'pk_test_wallet',
	js_url: 'https://js.stripe.com/v3/',
};

const cart: ResponseCart = {
	...getEmptyResponseCart(),
	currency: 'USD',
	products: [
		{
			...getEmptyResponseCartProduct(),
			product_name: 'Test Plan',
			item_subtotal_integer: 10000,
		},
	],
	sub_total_integer: 10000,
	sub_total_with_taxes_integer: 11000,
	total_tax_integer: 1000,
	total_cost_integer: 11000,
	tax: { location: {}, display_taxes: true },
};

const cardMethod: PaymentMethod = {
	id: 'card',
	paymentProcessorId: 'card',
	label: <span>Card</span>,
	submitButton: <button>Pay with card</button>,
	inactiveContent: <span>Card</span>,
	getAriaLabel: () => 'Card',
};

const getElement = () => mocks.element as ExpressCheckoutElementProps;

function Selection() {
	const [ selected, select ] = usePaymentMethodId();
	return (
		<>
			<div data-testid="selected">{ selected }</div>
			<div data-testid="available">{ useAvailablePaymentMethodIds().join( ',' ) }</div>
			<div data-testid="loading">
				{ useArePaymentMethodsLoading( [ 'apple-pay' ] ) ? 'loading' : 'loaded' }
			</div>
			<button onClick={ () => select( 'apple-pay' ) }>Choose Apple Pay</button>
		</>
	);
}

function renderCheckout( {
	processor = vi.fn( async () => makeSuccessResponse( {} ) ),
	validateForm,
}: {
	processor?: ( data: unknown ) => Promise< PaymentProcessorResponse >;
	validateForm?: () => Promise< boolean >;
} = {} ) {
	const onPaymentError = vi.fn();
	const methods = [
		cardMethod,
		createApplePayExpressMethod( {
			stripe: {} as Stripe,
			stripeConfiguration,
			cartKey: 'no-site',
		} ),
	];
	const processors = { 'apple-pay': processor, card: processor };
	const state = { isBlocked: false, isCartReloading: false };
	const ui = () => (
		<CheckoutProvider
			paymentMethods={ methods }
			paymentProcessors={ processors }
			onPaymentError={ onPaymentError }
			isValidating={ state.isCartReloading }
			selectFirstAvailablePaymentMethod
		>
			<Selection />
			<CheckoutStepGroup>
				<CheckoutFormSubmit disableSubmitButton={ state.isBlocked } validateForm={ validateForm } />
			</CheckoutStepGroup>
		</CheckoutProvider>
	);
	const view = render( ui() );
	return {
		processor,
		onPaymentError,
		unmount: view.unmount,
		rerender: () => view.rerender( ui() ),
		setBlocked: ( isBlocked: boolean ) => {
			state.isBlocked = isBlocked;
			view.rerender( ui() );
		},
		setCartReloading: ( isCartReloading: boolean ) => {
			state.isCartReloading = isCartReloading;
			view.rerender( ui() );
		},
	};
}

function reportReady( applePay: boolean ) {
	act( () =>
		getElement().onReady?.( {
			elementType: 'expressCheckout',
			availablePaymentMethods: { applePay },
		} as StripeExpressCheckoutElementReadyEvent )
	);
}

async function renderWithApplePaySelected( options?: Parameters< typeof renderCheckout >[ 0 ] ) {
	const checkout = renderCheckout( options );
	reportReady( true );
	act( () => screen.getByText( 'Choose Apple Pay' ).click() );
	await waitFor( () => expect( screen.getByTestId( 'express-checkout-element' ) ).toBeVisible() );
	return checkout;
}

function click() {
	const event = { resolve: vi.fn(), reject: vi.fn() };
	act( () => getElement().onClick?.( event as unknown as StripeExpressCheckoutElementClickEvent ) );
	return event;
}

function confirm() {
	mocks.isSheetOpen = true;
	const event = {
		// Stripe throws when the sheet isn't waiting for an answer.
		paymentFailed: vi.fn( () => {
			expect( mocks.isSheetOpen ).toBe( true );
			mocks.isSheetOpen = false;
		} ),
		billingDetails: { name: 'Ada Lovelace' },
	};
	// The handler is async, though the prop's type doesn't say so.
	const done = getElement().onConfirm(
		event as unknown as StripeExpressCheckoutElementConfirmEvent
	) as unknown as Promise< void >;
	return { event, done };
}

// Clicks the button, confirms the sheet and waits for the payment to finish.
async function payAndWait() {
	click();
	let confirmation!: ReturnType< typeof confirm >;
	await act( async () => {
		confirmation = confirm();
		await confirmation.done;
	} );
	return confirmation.event;
}

const activeButton = () => document.querySelector( '.checkout-submit-button--active button' );

describe( 'createApplePayExpressMethod', () => {
	beforeEach( () => {
		mocks.cart = cart;
		mocks.submit.mockReset().mockResolvedValue( {} );
		mocks.createPaymentMethod.mockReset().mockResolvedValue( {
			paymentMethod: { id: 'pm_123', billing_details: { name: 'Card Name' } },
		} );
	} );

	test( 'asks Stripe for Apple Pay only, and for a reusable payment method', () => {
		renderCheckout();
		expect( getElement().options?.paymentMethods ).toEqual( {
			applePay: 'always',
			googlePay: 'never',
			link: 'never',
			amazonPay: 'never',
			paypal: 'never',
			klarna: 'never',
		} );
		expect( mocks.elementsOptions as StripeElementsOptionsMode ).toEqual( {
			mode: 'payment',
			amount: 11000,
			currency: 'usd',
			setupFutureUsage: 'off_session',
			paymentMethodCreation: 'manual',
			paymentMethodTypes: [ 'card' ],
		} );
	} );

	test( 'is offered once Stripe reports it, without taking over the selection', () => {
		renderCheckout();
		expect( screen.getByTestId( 'available' ) ).toHaveTextContent( /^card$/ );
		reportReady( true );
		expect( screen.getByTestId( 'available' ) ).toHaveTextContent( 'card,apple-pay' );
		expect( screen.getByTestId( 'selected' ) ).toHaveTextContent( 'card' );
	} );

	test.each( [
		[ 'Stripe reports in', () => reportReady( true ) ],
		[ 'the element fails to load', () => getElement().onLoadError?.( {} as never ) ],
	] )( 'holds back the payment method list until %s', ( _, settle ) => {
		renderCheckout();
		expect( screen.getByTestId( 'loading' ) ).toHaveTextContent( 'loading' );
		act( settle );
		expect( screen.getByTestId( 'loading' ) ).toHaveTextContent( 'loaded' );
	} );

	test( 'stops holding back the payment method list if Stripe never answers', () => {
		vi.useFakeTimers();
		try {
			const { rerender } = renderCheckout();
			act( () => vi.advanceTimersByTime( 3000 ) );
			// Checkout re-renders a lot while it loads; that mustn't restart the wait.
			rerender();
			act( () => vi.advanceTimersByTime( 1999 ) );
			expect( screen.getByTestId( 'loading' ) ).toHaveTextContent( 'loading' );
			act( () => vi.advanceTimersByTime( 1 ) );
			expect( screen.getByTestId( 'loading' ) ).toHaveTextContent( 'loaded' );
			expect( screen.getByTestId( 'available' ) ).toHaveTextContent( /^card$/ );
		} finally {
			vi.useRealTimers();
		}
	} );

	test( 'is not offered when the browser is unsupported or the element fails to load', () => {
		renderCheckout();
		reportReady( false );
		expect( screen.getByTestId( 'available' ) ).toHaveTextContent( /^card$/ );
		reportReady( true );
		act( () => getElement().onLoadError?.( {} as never ) );
		expect( screen.getByTestId( 'available' ) ).toHaveTextContent( /^card$/ );
	} );

	test( 'renders nothing when there is nothing to pay', () => {
		mocks.cart = { ...cart, total_cost_integer: 0 };
		renderCheckout();
		expect( screen.queryByTestId( 'express-checkout-element' ) ).not.toBeInTheDocument();
	} );

	test( 'itemizes tax and credits when they add up to the total', async () => {
		mocks.cart = {
			...cart,
			credits_integer: 500,
			sub_total_with_taxes_integer: 11000,
			total_cost_integer: 10500,
		};
		await renderWithApplePaySelected();
		const { lineItems } = click().resolve.mock.calls[ 0 ][ 0 ];
		expect( lineItems.map( ( { amount }: { amount: number } ) => amount ) ).toEqual( [
			10000, 1000, -500,
		] );
	} );

	test( 'leaves out line items that do not add up to the total', async () => {
		mocks.cart = { ...cart, total_cost_integer: 9000 };
		await renderWithApplePaySelected();
		expect( click().resolve ).toHaveBeenCalledWith( { lineItems: undefined } );
	} );

	test( 'creates a payment method and sends it to the payment processor', async () => {
		const { processor } = await renderWithApplePaySelected();
		const event = await payAndWait();
		expect( mocks.submit ).toHaveBeenCalledBefore( mocks.createPaymentMethod );
		expect( processor ).toHaveBeenCalledTimes( 1 );
		expect( processor ).toHaveBeenCalledWith( {
			stripe: expect.objectContaining( { createPaymentMethod: expect.any( Function ) } ),
			paymentMethodToken: 'pm_123',
			name: 'Ada Lovelace',
			stripeConfiguration,
			applePayFlow: 'qr_code',
		} );
		expect( event.paymentFailed ).not.toHaveBeenCalled();
	} );

	test.each( [
		[ 'the form is invalid', () => mocks.submit.mockResolvedValue( { error: { message: 'No' } } ) ],
		[ 'Stripe throws', () => mocks.createPaymentMethod.mockRejectedValue( new Error( 'No' ) ) ],
	] )( 'tells the sheet that payment failed when %s', async ( _, arrange ) => {
		arrange();
		const { processor, onPaymentError } = await renderWithApplePaySelected();
		const event = await payAndWait();
		expect( event.paymentFailed ).toHaveBeenCalledTimes( 1 );
		expect( onPaymentError ).not.toHaveBeenCalled();
		expect( processor ).not.toHaveBeenCalled();
	} );

	test( 'shows the error in checkout when Stripe refuses the payment method', async () => {
		mocks.createPaymentMethod.mockResolvedValue( { error: { message: 'Card not supported' } } );
		const { processor, onPaymentError } = await renderWithApplePaySelected();
		const event = await payAndWait();
		expect( event.paymentFailed ).not.toHaveBeenCalled();
		expect( onPaymentError ).toHaveBeenCalledWith(
			expect.objectContaining( { transactionError: 'Card not supported' } )
		);
		expect( processor ).not.toHaveBeenCalled();
	} );

	test( 'shows a declined payment in checkout and allows another try', async () => {
		const processor = vi
			.fn()
			.mockResolvedValueOnce( makeErrorResponse( 'Card declined' ) )
			.mockResolvedValueOnce( makeSuccessResponse( {} ) );
		const { onPaymentError } = await renderWithApplePaySelected( { processor } );
		const event = await payAndWait();
		expect( event.paymentFailed ).not.toHaveBeenCalled();
		expect( onPaymentError ).toHaveBeenCalledTimes( 1 );
		expect( onPaymentError ).toHaveBeenCalledWith(
			expect.objectContaining( { transactionError: 'Card declined' } )
		);

		await waitFor( () => expect( screen.getByTestId( 'express-checkout-element' ) ).toBeVisible() );
		await payAndWait();
		expect( onPaymentError ).toHaveBeenCalledTimes( 1 );
		expect( processor ).toHaveBeenCalledTimes( 2 );
	} );

	test( "shows checkout's form errors, which it does not report itself", async () => {
		const { processor, onPaymentError } = await renderWithApplePaySelected( {
			validateForm: async () => false,
		} );
		const event = await payAndWait();
		expect( processor ).not.toHaveBeenCalled();
		expect( event.paymentFailed ).not.toHaveBeenCalled();
		expect( onPaymentError ).toHaveBeenCalledTimes( 1 );
		expect( onPaymentError ).toHaveBeenCalledWith(
			expect.objectContaining( {
				transactionError: 'Please check the details above, then pay again.',
			} )
		);
	} );

	describe( 'when the cart reloads with the sheet open', () => {
		async function confirmWhileCartReloads() {
			const checkout = await renderWithApplePaySelected();
			click();
			checkout.setCartReloading( true );
			let confirmation!: ReturnType< typeof confirm >;
			await act( async () => {
				confirmation = confirm();
			} );
			expect( mocks.submit ).not.toHaveBeenCalled();
			return {
				...checkout,
				event: confirmation.event,
				finish: () =>
					act( async () => {
						await confirmation.done;
					} ),
			};
		}

		test( 'waits for it and then pays', async () => {
			const checkout = await confirmWhileCartReloads();
			checkout.setCartReloading( false );
			await checkout.finish();
			expect( checkout.processor ).toHaveBeenCalledTimes( 1 );
			expect( checkout.event.paymentFailed ).not.toHaveBeenCalled();
			expect( checkout.onPaymentError ).not.toHaveBeenCalled();
		} );

		test( 'does not charge if the total changed', async () => {
			const checkout = await confirmWhileCartReloads();
			mocks.cart = { ...cart, total_cost_integer: 22000 };
			checkout.setCartReloading( false );
			await checkout.finish();
			expect( checkout.processor ).not.toHaveBeenCalled();
			expect( checkout.event.paymentFailed ).toHaveBeenCalledTimes( 1 );
		} );

		test( 'gives up if the reload does not finish', async () => {
			vi.useFakeTimers( { shouldAdvanceTime: true } );
			try {
				const checkout = await confirmWhileCartReloads();
				await act( async () => {
					await vi.advanceTimersByTimeAsync( 10000 );
				} );
				await checkout.finish();
				expect( checkout.processor ).not.toHaveBeenCalled();
				expect( checkout.event.paymentFailed ).toHaveBeenCalledTimes( 1 );
			} finally {
				vi.useRealTimers();
			}
		} );
	} );

	test( 'can be used again after the sheet is cancelled', async () => {
		const { processor } = await renderWithApplePaySelected();
		click();
		act( () => getElement().onCancel?.( { elementType: 'expressCheckout' } ) );
		expect( screen.getByTestId( 'express-checkout-element' ) ).toBeVisible();
		await payAndWait();
		expect( processor ).toHaveBeenCalledTimes( 1 );
	} );

	test( 'pays once when confirmed twice', async () => {
		const { processor } = await renderWithApplePaySelected();
		click();
		await act( async () => {
			await Promise.all( [ confirm().done, confirm().done ] );
		} );
		expect( mocks.createPaymentMethod ).toHaveBeenCalledTimes( 1 );
		expect( processor ).toHaveBeenCalledTimes( 1 );
	} );

	test( 'shows a disabled button and rejects clicks while checkout is blocked', async () => {
		const { setBlocked, processor } = await renderWithApplePaySelected();
		setBlocked( true );
		expect( screen.getByTestId( 'express-checkout-element' ) ).not.toBeVisible();
		expect( activeButton() ).toBeDisabled();
		const event = click();
		expect( event.reject ).toHaveBeenCalled();
		expect( event.resolve ).not.toHaveBeenCalled();
		expect( ( await payAndWait() ).paymentFailed ).toHaveBeenCalled();
		expect( processor ).not.toHaveBeenCalled();

		setBlocked( false );
		expect( screen.getByTestId( 'express-checkout-element' ) ).toBeVisible();
	} );

	describe.each( [
		[ 'Stripe checks the form', mocks.submit, {}, 1 ],
		[
			'Stripe creates the payment method',
			mocks.createPaymentMethod,
			{ paymentMethod: { id: 'pm_123', billing_details: {} } },
			0,
		],
	] )( 'while %s', ( _when, pendingCall, result, sheetFailures ) => {
		type SetBlocked = ( isBlocked: boolean ) => void;
		const setTotal = ( total_cost_integer: number ) => ( setBlocked: SetBlocked ) => {
			mocks.cart = { ...cart, total_cost_integer };
			setBlocked( false );
		};

		async function confirmAndHold() {
			let finish: ( value: unknown ) => void = () => {};
			pendingCall.mockReturnValue( new Promise( ( resolve ) => ( finish = resolve ) ) );
			click();
			let confirmation!: ReturnType< typeof confirm >;
			await act( async () => {
				confirmation = confirm();
			} );
			expect( pendingCall ).toHaveBeenCalledTimes( 1 );
			return {
				event: confirmation.event,
				finish: () =>
					act( async () => {
						finish( result );
						await confirmation.done;
					} ),
			};
		}

		test.each( [
			[ 'checkout is blocked', ( setBlocked: SetBlocked ) => setBlocked( true ), true ],
			[ 'the total changes', setTotal( 22000 ), true ],
			[ 'the cart becomes free', setTotal( 0 ), false ],
		] )( 'does not charge if %s', async ( _what, change, isStillShown ) => {
			const checkout = await renderWithApplePaySelected();
			const { event, finish } = await confirmAndHold();
			change( checkout.setBlocked );
			await finish();
			expect( checkout.processor ).not.toHaveBeenCalled();

			// The sheet can only be told while it's open and the button is there.
			const expectedSheetFailures = isStillShown ? sheetFailures : 0;
			expect( event.paymentFailed ).toHaveBeenCalledTimes( expectedSheetFailures );
			expect( checkout.onPaymentError ).toHaveBeenCalledTimes( 1 - expectedSheetFailures );
		} );

		test( 'does not charge if checkout is closed', async () => {
			const checkout = await renderWithApplePaySelected();
			const { event, finish } = await confirmAndHold();
			checkout.unmount();
			await finish();
			expect( checkout.processor ).not.toHaveBeenCalled();
			expect( event.paymentFailed ).not.toHaveBeenCalled();
		} );
	} );
} );
