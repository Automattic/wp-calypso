/**
 * @vitest-environment jsdom
 */
// @ts-nocheck - TODO: Fix TypeScript issues
import { StripeHookProvider } from '@automattic/calypso-stripe';
import {
	CheckoutProvider,
	CheckoutStepGroup,
	PaymentMethodStep,
	makeSuccessResponse,
	CheckoutFormSubmit,
} from '@automattic/composite-checkout';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { Provider as ReduxProvider } from 'react-redux';
import { vi } from 'vitest';
import GlobalNotices from 'calypso/components/global-notices';
import { useCalypsoCheckoutNotices } from 'calypso/my-sites/checkout/calypso-checkout-notices';
import { CheckoutHostProvider } from 'calypso/my-sites/checkout/src/hooks/use-checkout-host';
import {
	createCreditCardPaymentMethodStore,
	createCreditCardMethod,
} from 'calypso/my-sites/checkout/src/payment-methods/credit-card';
import { createTestReduxStore, fetchStripeConfiguration, stripeConfiguration } from './util';
import type { CardStoreType } from 'calypso/my-sites/checkout/src/payment-methods/credit-card/types';

vi.mock( '@stripe/react-stripe-js', async () => {
	const mockUseElements = () => ( {
		getElement: () => {
			// The credit card payment method submit button requires passing
			// the cardNumberElement to the payment processor. If the element
			// cannot be found, it displays an error to the user. In order to
			// test that the payment processor is called, we must mock the
			// element, but mocking the whole field itself is quite difficult,
			// so instead here we just mock the `useElements()` function which
			// the submit button (`CreditCardPayButton`) uses to find the field
			// and return a mock object.
			return {};
		},
	} );

	const stripe =
		await vi.importActual< typeof import( '@stripe/react-stripe-js' ) >(
			'@stripe/react-stripe-js'
		);
	return { ...stripe, useElements: mockUseElements };
} );

function TestWrapper( { paymentProcessors = undefined, additionalMethodArgs = undefined } ) {
	const [ store ] = useState( () => createTestReduxStore() );
	const [ queryClient ] = useState( () => new QueryClient() );

	return (
		<ReduxProvider store={ store }>
			<QueryClientProvider client={ queryClient }>
				<TestWrapperInner
					paymentProcessors={ paymentProcessors }
					additionalMethodArgs={ additionalMethodArgs }
				/>
			</QueryClientProvider>
		</ReduxProvider>
	);
}

function TestWrapperInner( { paymentProcessors = undefined, additionalMethodArgs = undefined } ) {
	const creditCardStore = useCreateCreditCardStore();
	const paymentMethod = useCreateCreditCardMethod( creditCardStore, additionalMethodArgs );
	const notices = useCalypsoCheckoutNotices();
	return (
		<CheckoutHostProvider
			cartKey="no-site"
			siteId={ null }
			user={ null }
			sitelessCheckoutType={ undefined }
			isGiftPurchase={ false }
			isAgencyPurchase={ false }
			getCheckoutUrl={ () => window.location.href }
			pendingPageOrigin={ null }
			signupFlow={ null }
			onLeave={ () => {} }
			logOut={ () => {} }
			onQuantityChange={ () => {} }
			notices={ notices }
		>
			<GlobalNotices />
			<StripeHookProvider fetchStripeConfiguration={ fetchStripeConfiguration }>
				<CheckoutProvider
					paymentMethods={ [ paymentMethod ] }
					selectFirstAvailablePaymentMethod
					paymentProcessors={ paymentProcessors ?? {} }
				>
					<CheckoutStepGroup>
						<CompleteCreditCardFields store={ creditCardStore } />
						<PaymentMethodStep />
						<CheckoutFormSubmit />
					</CheckoutStepGroup>
				</CheckoutProvider>
			</StripeHookProvider>
		</CheckoutHostProvider>
	);
}

const customerName = 'Human Person';
const cardNumber = '4242424242424242';
const cardExpiry = '05/99';
const cardCvv = '123';
const activePayButtonText = 'Complete Checkout';

// Stripe never loads here, so the fields stay in a `display: none` wrapper and can't take focus.
const enterCardholderName = () =>
	fireEvent.change( screen.getAllByLabelText( /Cardholder name/i )[ 1 ], {
		target: { value: customerName },
	} );

function useCreateCreditCardMethod( store: CardStoreType, additionalArgs = undefined ) {
	const [ method ] = useState( () =>
		createCreditCardMethod( {
			store,
			submitButtonContent: activePayButtonText,
			...additionalArgs,
		} )
	);
	return method;
}

function useCreateCreditCardStore() {
	const [ store ] = useState( () => createCreditCardPaymentMethodStore( {} ) );
	return store;
}

function CompleteCreditCardFields( { store }: { store: CardStoreType } ) {
	const completeFields = () => {
		// Stripe fields will not actually operate in this test so we have to pretend they are complete.
		store.setCardDataComplete( 'cardNumber', true );
		store.setCardDataComplete( 'cardExpiry', true );
		store.setCardDataComplete( 'cardCvc', true );
	};
	return <button onClick={ completeFields }>Mark credit fields as complete</button>;
}

describe( 'Credit card payment method', () => {
	it( 'renders a credit card option', async () => {
		render( <TestWrapper paymentProcessors={ { card: () => makeSuccessResponse( 'ok' ) } } /> );
		await waitFor( () => {
			expect( screen.queryByText( 'Credit or debit card' ) ).toBeInTheDocument();
		} );
	} );

	it( 'renders submit button when credit card is selected', async () => {
		render( <TestWrapper paymentProcessors={ { card: () => makeSuccessResponse( 'ok' ) } } /> );
		await waitFor( () => {
			expect( screen.queryByText( activePayButtonText ) ).toBeInTheDocument();
		} );
	} );

	it( 'submits the data to the processor when the submit button is pressed', async () => {
		const user = userEvent.setup();
		const processorFunction = vi.fn( () => Promise.resolve( makeSuccessResponse( {} ) ) );
		render( <TestWrapper paymentProcessors={ { card: processorFunction } }></TestWrapper> );
		await waitFor( () => expect( screen.getByText( activePayButtonText ) ).not.toBeDisabled() );

		enterCardholderName();
		await user.type( screen.getByLabelText( /Card number/i ), cardNumber );
		await user.type( screen.getByLabelText( /Expiry date/i ), cardExpiry );
		await user.type( screen.getAllByLabelText( /Security code/i )[ 0 ], cardCvv );

		await user.click( await screen.findByText( 'Mark credit fields as complete' ) );

		await user.click( await screen.findByText( activePayButtonText ) );
		await waitFor( () => {
			expect( processorFunction ).toHaveBeenCalledWith( {
				name: customerName,
				eventSource: 'checkout',
				paymentPartner: 'stripe',
				countryCode: '',
				postalCode: '',
				stripe: null,
				cardNumberElement: {},
				stripeConfiguration,
				useForAllSubscriptions: false,
			} );
		} );
	} );

	it( 'does not submit the data to the processor when the submit button is pressed if fields are missing', async () => {
		const processorFunction = vi.fn( () => Promise.resolve( makeSuccessResponse( {} ) ) );
		render( <TestWrapper paymentProcessors={ { card: processorFunction } }></TestWrapper> );
		await waitFor( () => expect( screen.getByText( activePayButtonText ) ).not.toBeDisabled() );
		await userEvent.click( await screen.findByText( activePayButtonText ) );
		await waitFor( () => {
			expect( processorFunction ).not.toHaveBeenCalled();
		} );
	} );

	it( 'displays error message overlay when a credit card field is empty and submit is clicked', async () => {
		const user = userEvent.setup();
		const processorFunction = vi.fn( () => Promise.resolve( makeSuccessResponse( {} ) ) );
		render( <TestWrapper paymentProcessors={ { card: processorFunction } }></TestWrapper> );

		await waitFor( () => expect( screen.getByText( activePayButtonText ) ).not.toBeDisabled() );

		// Fill in the cardholder name only. Typing into the Stripe elements does
		// not mark them complete here (they never really run in this test, so
		// only CompleteCreditCardFields can flip that), so all three stay empty.
		enterCardholderName();

		// Try to submit the form
		await user.click( await screen.findByText( activePayButtonText ) );

		// Verify the error message overlay appears and names every empty field,
		// in the order the fields appear in the form. The store reports them in
		// a different order (cardNumber, cardCvc, cardExpiry), so this also
		// covers the reordering.
		const element = await screen.findByText(
			'Please fill out the required fields: Card number, Expiry date, and Security code'
		);
		expect( element ).not.toBeFalsy();
	} );

	it( 'names the cardholder name in the error message when only that field is empty', async () => {
		const user = userEvent.setup();
		const processorFunction = vi.fn( () => Promise.resolve( makeSuccessResponse( {} ) ) );
		render( <TestWrapper paymentProcessors={ { card: processorFunction } }></TestWrapper> );

		await waitFor( () => expect( screen.getByText( activePayButtonText ) ).not.toBeDisabled() );

		// Complete the card fields but leave the cardholder name empty.
		await user.click( await screen.findByText( 'Mark credit fields as complete' ) );
		await user.click( await screen.findByText( activePayButtonText ) );

		const element = await screen.findByText(
			'Please fill out the required fields: Cardholder name'
		);
		expect( element ).not.toBeFalsy();
		expect( processorFunction ).not.toHaveBeenCalled();
	} );

	it( 'names the missing billing fields when using Ebanx', async () => {
		const user = userEvent.setup();
		const processorFunction = vi.fn( () => Promise.resolve( makeSuccessResponse( {} ) ) );
		render(
			<TestWrapper
				paymentProcessors={ { card: processorFunction } }
				additionalMethodArgs={ { shouldUseEbanx: true } }
			/>
		);

		await waitFor( () => expect( screen.getByText( activePayButtonText ) ).not.toBeDisabled() );
		await user.click( await screen.findByText( activePayButtonText ) );

		// Every billing field is empty, so all of them are named, in form order.
		const element = await screen.findByText(
			'Please fill out the required fields: Cardholder name, Taxpayer Identification Number, Phone, Address, Street Number, City, State, and Postal Code'
		);
		expect( element ).not.toBeFalsy();
		expect( processorFunction ).not.toHaveBeenCalled();
	} );
} );
