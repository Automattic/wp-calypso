import {
	Button,
	FormStatus,
	useFormStatus,
	useTogglePaymentMethod,
	useTransactionStatus,
} from '@automattic/composite-checkout';
import {
	ApplePayLabel,
	ApplePaySummary,
	usePaymentRequestOptions,
} from '@automattic/wpcom-checkout';
import styled from '@emotion/styled';
import { Elements, ExpressCheckoutElement, useElements, useStripe } from '@stripe/react-stripe-js';
import { useI18n } from '@wordpress/react-i18n';
import debugFactory from 'debug';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { PaymentRequestOptions, StripeConfiguration } from '@automattic/calypso-stripe';
import type { PaymentMethod, PaymentMethodSubmitButtonProps } from '@automattic/composite-checkout';
import type { CartKey } from '@automattic/shopping-cart';
import type {
	Stripe,
	StripeExpressCheckoutElementClickEvent,
	StripeExpressCheckoutElementConfirmEvent,
	StripeExpressCheckoutElementOptions,
} from '@stripe/stripe-js';

const debug = debugFactory( 'calypso:checkout:apple-pay-express' );

const APPLE_PAY_ID = 'apple-pay';

// Stripe makes its frame a little wider than the button, and Calypso caps every
// iframe at 100%, which would cut the button short.
const ElementWrapper = styled.div`
	iframe {
		max-width: none;
	}
`;

const EXPRESS_CHECKOUT_OPTIONS: StripeExpressCheckoutElementOptions = {
	billingAddressRequired: true,
	paymentMethods: {
		// Outside Safari, Stripe only offers Apple Pay when this is 'always'.
		applePay: 'always',
		googlePay: 'never',
		link: 'never',
		amazonPay: 'never',
		paypal: 'never',
		klarna: 'never',
	},
};

type ApplePayExpressMethodProps = {
	stripe: Stripe;
	stripeConfiguration: StripeConfiguration;
	cartKey: CartKey;
};

function getLineItems( { displayItems = [], total }: PaymentRequestOptions ) {
	const lineItems = displayItems.map( ( { label, amount } ) => ( { name: label, amount } ) );
	const sum = lineItems.reduce( ( subtotal, { amount } ) => subtotal + amount, 0 );
	// Stripe rejects line items that add up to more than the total.
	return sum === total.amount ? lineItems : undefined;
}

function getPriceKey( { currency, total }: PaymentRequestOptions ) {
	return `${ currency }:${ total.amount }`;
}

function ApplePayExpressButton( {
	stripeConfiguration,
	paymentRequestOptions,
	disabled,
	onClick,
}: {
	stripeConfiguration: StripeConfiguration;
	paymentRequestOptions: PaymentRequestOptions;
} & PaymentMethodSubmitButtonProps ) {
	const { __ } = useI18n();
	const stripe = useStripe();
	const elements = useElements();
	const { formStatus } = useFormStatus();
	const { setTransactionError } = useTransactionStatus();
	const togglePaymentMethod = useTogglePaymentMethod();
	const [ isAvailable, setIsAvailable ] = useState< boolean | undefined >();

	// This doesn't register itself as a loading payment method. Checkout holds
	// back the whole list for those, and nothing else depends on this one.
	useEffect( () => {
		if ( isAvailable !== undefined ) {
			togglePaymentMethod( APPLE_PAY_ID, isAvailable );
		}
	}, [ isAvailable, togglePaymentMethod ] );

	// The payment sheet can stay open while checkout changes behind it, so the
	// handlers need the current values, even after awaiting.
	const priceKey = getPriceKey( paymentRequestOptions );
	const latest = useRef( { disabled, onClick, priceKey } );
	useLayoutEffect( () => {
		latest.current = { disabled, onClick, priceKey };
	} );
	// A cart that becomes free unmounts this button, which would leave the
	// values above out of date.
	const isMounted = useRef( false );
	useLayoutEffect( () => {
		isMounted.current = true;
		return () => {
			isMounted.current = false;
		};
	}, [] );
	const approvedPriceKey = useRef< string | null >( null );
	const isConfirming = useRef( false );

	const canConfirm = () =>
		isMounted.current &&
		! latest.current.disabled &&
		latest.current.priceKey === approvedPriceKey.current;

	const showError = ( message?: string ) =>
		setTransactionError(
			message ?? __( "Sorry, we couldn't process your payment. Please try again later." )
		);

	// Only while the payment sheet is open: `paymentFailed()` throws once it's closed.
	const failSheet = ( event: StripeExpressCheckoutElementConfirmEvent, message?: string ) => {
		if ( isMounted.current ) {
			event.paymentFailed( { reason: 'fail', message } );
		} else {
			showError( message );
		}
	};

	const handleClick = ( event: StripeExpressCheckoutElementClickEvent ) => {
		if ( latest.current.disabled ) {
			event.reject();
			return;
		}
		approvedPriceKey.current = priceKey;
		event.resolve( { lineItems: getLineItems( paymentRequestOptions ) } );
	};

	// Returns nothing if it failed, after reporting the failure.
	const createPaymentMethod = async ( event: StripeExpressCheckoutElementConfirmEvent ) => {
		if ( ! stripe || ! elements || ! canConfirm() ) {
			failSheet( event );
			return;
		}
		try {
			const { error } = await elements.submit();
			if ( error || ! canConfirm() ) {
				failSheet( event, error?.message );
				return;
			}
			return await stripe.createPaymentMethod( { elements } );
		} catch ( error ) {
			debug( 'creating the payment method failed', error );
			failSheet( event );
		}
	};

	const submitPayment = async ( event: StripeExpressCheckoutElementConfirmEvent ) => {
		const result = await createPaymentMethod( event );
		if ( ! result ) {
			return;
		}

		// Stripe has closed the sheet by now, with or without an error.
		const { paymentMethod, error } = result;
		const { onClick: processPayment } = latest.current;
		if ( error || ! processPayment || ! canConfirm() ) {
			showError( error?.message );
			return;
		}

		await processPayment( {
			stripe,
			paymentMethodToken: paymentMethod.id,
			name: event.billingDetails?.name ?? paymentMethod.billing_details.name ?? '',
			stripeConfiguration,
		} );
	};

	const handleConfirm = async ( event: StripeExpressCheckoutElementConfirmEvent ) => {
		if ( isConfirming.current ) {
			return;
		}
		isConfirming.current = true;
		try {
			await submitPayment( event );
		} catch ( error ) {
			// `processPayment()` has already reported it.
			debug( 'processing the payment failed', error );
		} finally {
			isConfirming.current = false;
		}
	};

	const isButtonVisible = Boolean( isAvailable ) && ! disabled;
	const isSubmitting = formStatus === FormStatus.SUBMITTING;

	return (
		<>
			{ /* The element has no disabled state, and it has to stay mounted to
			     report availability, so it's hidden whenever it can't be used. */ }
			<ElementWrapper hidden={ ! isButtonVisible }>
				<ExpressCheckoutElement
					options={ EXPRESS_CHECKOUT_OPTIONS }
					onReady={ ( { availablePaymentMethods } ) =>
						setIsAvailable( Boolean( availablePaymentMethods?.applePay ) )
					}
					onAvailablePaymentMethodsChange={ ( { paymentMethods } ) =>
						setIsAvailable( Boolean( paymentMethods?.applePay?.available ) )
					}
					onLoadError={ () => setIsAvailable( false ) }
					onClick={ handleClick }
					onConfirm={ handleConfirm }
				/>
			</ElementWrapper>
			{ ! isButtonVisible && (
				<Button disabled fullWidth isBusy={ isSubmitting }>
					{ isSubmitting ? __( 'Completing your purchase' ) : __( 'Apple Pay' ) }
				</Button>
			) }
		</>
	);
}

function ApplePayExpressSubmitButton( {
	stripe,
	stripeConfiguration,
	cartKey,
	disabled,
	onClick,
}: ApplePayExpressMethodProps & PaymentMethodSubmitButtonProps ) {
	const paymentRequestOptions = usePaymentRequestOptions( stripeConfiguration, cartKey );
	const amount = paymentRequestOptions?.total.amount ?? 0;
	const currency = paymentRequestOptions?.currency;

	const elementsOptions = useMemo(
		() => ( {
			mode: 'payment' as const,
			amount,
			currency: currency ?? '',
			setupFutureUsage: 'off_session' as const,
			paymentMethodCreation: 'manual' as const,
			paymentMethodTypes: [ 'card' ],
		} ),
		[ amount, currency ]
	);

	// Stripe doesn't accept a zero amount for a payment.
	if ( ! paymentRequestOptions || ! currency || amount <= 0 ) {
		return null;
	}

	return (
		<Elements key={ stripeConfiguration.public_key } stripe={ stripe } options={ elementsOptions }>
			<ApplePayExpressButton
				stripeConfiguration={ stripeConfiguration }
				paymentRequestOptions={ paymentRequestOptions }
				disabled={ disabled }
				onClick={ onClick }
			/>
		</Elements>
	);
}

/**
 * Apple Pay for browsers without Apple's own payment API, where Stripe's
 * Express Checkout Element shows a code to scan with an iPhone. Browsers that
 * have the API use `createApplePayMethod()`.
 */
export function createApplePayExpressMethod( props: ApplePayExpressMethodProps ): PaymentMethod {
	return {
		id: APPLE_PAY_ID,
		paymentProcessorId: APPLE_PAY_ID,
		label: <ApplePayLabel />,
		submitButton: <ApplePayExpressSubmitButton { ...props } />,
		inactiveContent: <ApplePaySummary />,
		getAriaLabel: ( __: ( text: string ) => string ) => __( 'Apple Pay' ),
		isInitiallyDisabled: true,
	};
}
