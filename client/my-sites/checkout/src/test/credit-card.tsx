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
	useTogglePaymentMethod,
} from '@automattic/composite-checkout';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { Provider as ReduxProvider } from 'react-redux';
import { vi } from 'vitest';
import GlobalNotices from 'calypso/components/global-notices';
import { useCalypsoCheckoutNotices } from 'calypso/my-sites/checkout/calypso-checkout-notices';
import { PaymentTabs } from 'calypso/my-sites/checkout/src/components/checkout-redesign/payment-tabs';
import { CheckoutHostProvider } from 'calypso/my-sites/checkout/src/hooks/use-checkout-host';
import {
	createCreditCardPaymentMethodStore,
	createCreditCardMethod,
} from 'calypso/my-sites/checkout/src/payment-methods/credit-card';
import { createTestReduxStore, fetchStripeConfiguration, stripeConfiguration } from './util';
import type { CardStoreType } from 'calypso/my-sites/checkout/src/payment-methods/credit-card/types';

// Stripe's card fields are iframes: they report focus and typing only through
// their onFocus and onChange props, which tests call from here.
const stripeFields = vi.hoisted( () => ( {} ) );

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

	const mockStripeField = ( name: string ) => ( props ) => {
		stripeFields[ name ] = props;
		return null;
	};

	const stripe =
		await vi.importActual< typeof import( '@stripe/react-stripe-js' ) >(
			'@stripe/react-stripe-js'
		);
	return {
		...stripe,
		useElements: mockUseElements,
		CardNumberElement: mockStripeField( 'CardNumberElement' ),
		CardExpiryElement: mockStripeField( 'CardExpiryElement' ),
		CardCvcElement: mockStripeField( 'CardCvcElement' ),
	};
} );

const mockMethod = ( id: string, label: string ) => ( {
	id,
	paymentProcessorId: id,
	label,
	submitButton: <button>Pay with { label }</button>,
	inactiveContent: label,
	getAriaLabel: () => label,
} );
const lateWallet = { ...mockMethod( 'google-pay', 'Google Pay' ), isInitiallyDisabled: true };
const otherMethod = mockMethod( 'paypal-js', 'PayPal' );

function EnableLateWallet() {
	const togglePaymentMethod = useTogglePaymentMethod();
	return <button onClick={ () => togglePaymentMethod( 'google-pay', true ) }>Enable wallet</button>;
}

function TestWrapper( {
	paymentProcessors = undefined,
	additionalMethodArgs = undefined,
	withLateWallet = false,
	withPaymentTabs = false,
	isList = false,
} ) {
	const [ store ] = useState( () => createTestReduxStore() );
	const [ queryClient ] = useState( () => new QueryClient() );

	return (
		<ReduxProvider store={ store }>
			<QueryClientProvider client={ queryClient }>
				<TestWrapperInner
					paymentProcessors={ paymentProcessors }
					additionalMethodArgs={ additionalMethodArgs }
					withLateWallet={ withLateWallet }
					withPaymentTabs={ withPaymentTabs }
					isList={ isList }
				/>
			</QueryClientProvider>
		</ReduxProvider>
	);
}

function TestWrapperInner( {
	paymentProcessors = undefined,
	additionalMethodArgs = undefined,
	withLateWallet = false,
	withPaymentTabs = false,
	isList = false,
} ) {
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
					paymentMethods={
						withLateWallet ? [ lateWallet, paymentMethod, otherMethod ] : [ paymentMethod ]
					}
					selectFirstAvailablePaymentMethod
					paymentProcessors={ paymentProcessors ?? {} }
				>
					{ withPaymentTabs ? (
						<PaymentTabs isList={ isList } />
					) : (
						<CheckoutStepGroup>
							<CompleteCreditCardFields store={ creditCardStore } />
							<PaymentMethodStep />
							<CheckoutFormSubmit />
						</CheckoutStepGroup>
					) }
					<EnableLateWallet />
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

		await user.type( screen.getAllByLabelText( /Cardholder name/i )[ 1 ], customerName );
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
		await user.type( screen.getAllByLabelText( /Cardholder name/i )[ 1 ], customerName );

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

describe( 'Credit card payment method, when a wallet becomes available later', () => {
	const renderWithLateWallet = async ( additionalMethodArgs = undefined, wrapperProps = {} ) => {
		const user = userEvent.setup();
		const succeed = () => makeSuccessResponse( 'ok' );
		render(
			<TestWrapper
				withLateWallet
				additionalMethodArgs={ additionalMethodArgs }
				paymentProcessors={ { card: succeed, 'google-pay': succeed, 'paypal-js': succeed } }
				{ ...wrapperProps }
			/>
		);
		expect( await screen.findByRole( 'radio', { name: 'Credit Card' } ) ).toBeChecked();
		return user;
	};

	const showCardFields = () => act( () => stripeFields.CardNumberElement.onReady() );

	it( 'selects the wallet when the buyer has not used the card form', async () => {
		const user = await renderWithLateWallet();

		await user.click( screen.getByText( 'Enable wallet' ) );

		expect( await screen.findByRole( 'radio', { name: 'Google Pay' } ) ).toBeChecked();
	} );

	it( 'keeps the card when the buyer focused the cardholder name', async () => {
		const user = await renderWithLateWallet();
		await user.click( screen.getAllByLabelText( /Cardholder name/i )[ 1 ] );

		await user.click( screen.getByText( 'Enable wallet' ) );

		expect( await screen.findByRole( 'radio', { name: 'Google Pay' } ) ).not.toBeChecked();
		expect( screen.getByRole( 'radio', { name: 'Credit Card' } ) ).toBeChecked();
	} );

	it.each( [ 'CardNumberElement', 'CardExpiryElement', 'CardCvcElement' ] )(
		'keeps the card when the buyer focused the Stripe %s',
		async ( field ) => {
			const user = await renderWithLateWallet();
			act( () => stripeFields[ field ].onFocus() );

			await user.click( screen.getByText( 'Enable wallet' ) );

			expect( await screen.findByRole( 'radio', { name: 'Google Pay' } ) ).not.toBeChecked();
			expect( screen.getByRole( 'radio', { name: 'Credit Card' } ) ).toBeChecked();
		}
	);

	it( 'keeps the card when the buyer typed in the Stripe card number', async () => {
		const user = await renderWithLateWallet();
		act( () =>
			stripeFields.CardNumberElement.onChange( {
				elementType: 'cardNumber',
				complete: false,
				empty: false,
				brand: 'visa',
			} )
		);

		await user.click( screen.getByText( 'Enable wallet' ) );

		expect( await screen.findByRole( 'radio', { name: 'Google Pay' } ) ).not.toBeChecked();
		expect( screen.getByRole( 'radio', { name: 'Credit Card' } ) ).toBeChecked();
	} );

	it( 'keeps the card when the buyer focused the cardholder name in the Ebanx form', async () => {
		const user = await renderWithLateWallet( { shouldUseEbanx: true } );
		await user.click( screen.getByLabelText( /Cardholder name/i ) );

		await user.click( screen.getByText( 'Enable wallet' ) );

		expect( await screen.findByRole( 'radio', { name: 'Google Pay' } ) ).not.toBeChecked();
		expect( screen.getByRole( 'radio', { name: 'Credit Card' } ) ).toBeChecked();
	} );

	it( 'does not select the card when its form gets focus after another method was picked', async () => {
		const user = await renderWithLateWallet();
		await user.click( screen.getByRole( 'radio', { name: 'PayPal' } ) );

		await user.click( screen.getAllByLabelText( /Cardholder name/i )[ 1 ] );

		expect( screen.getByRole( 'radio', { name: 'PayPal' } ) ).toBeChecked();
	} );

	it( 'does not select the card when Stripe reports a card number change after another method was picked', async () => {
		const user = await renderWithLateWallet();
		showCardFields();
		expect( screen.getByText( 'Card number' ) ).toBeVisible();
		await user.click( screen.getByRole( 'radio', { name: 'PayPal' } ) );

		act( () =>
			stripeFields.CardNumberElement.onChange( {
				elementType: 'cardNumber',
				complete: false,
				empty: false,
				brand: 'visa',
			} )
		);

		expect( screen.getByRole( 'radio', { name: 'PayPal' } ) ).toBeChecked();
	} );

	it.each( [
		[ 'CardExpiryElement', 'cardExpiry', 'Expiry date' ],
		[ 'CardCvcElement', 'cardCvc', 'Security code' ],
	] )(
		'keeps the card when the buyer typed in the Stripe %s',
		async ( field, elementType, label ) => {
			const user = await renderWithLateWallet();
			showCardFields();
			expect( screen.getByText( label ) ).toBeVisible();
			act( () =>
				stripeFields[ field ].onChange( {
					elementType,
					complete: false,
					empty: false,
				} )
			);

			await user.click( screen.getByText( 'Enable wallet' ) );

			expect( await screen.findByRole( 'radio', { name: 'Google Pay' } ) ).not.toBeChecked();
			expect( screen.getByRole( 'radio', { name: 'Credit Card' } ) ).toBeChecked();
		}
	);

	it.each( [
		[ 'tiles', false ],
		[ 'list', true ],
	] )(
		'does not re-select the card when its folding form gets focus in %s layout',
		async ( _layout, isList ) => {
			const user = await renderWithLateWallet( undefined, {
				withPaymentTabs: true,
				isList,
			} );
			showCardFields();
			const cardholderName = screen.getByLabelText( /Cardholder name/i );
			expect( cardholderName ).toBeVisible();

			const originalAnimate = Element.prototype.animate;
			Element.prototype.animate = vi.fn( () => ( { cancel: vi.fn() } ) );
			try {
				await user.click( screen.getByRole( 'radio', { name: 'PayPal' } ) );
				expect( screen.getByRole( 'radio', { name: 'PayPal' } ) ).toBeChecked();

				await user.click( cardholderName );

				expect( screen.getByRole( 'radio', { name: 'PayPal' } ) ).toBeChecked();
			} finally {
				if ( originalAnimate ) {
					Element.prototype.animate = originalAnimate;
				} else {
					delete Element.prototype.animate;
				}
			}
		}
	);
} );
