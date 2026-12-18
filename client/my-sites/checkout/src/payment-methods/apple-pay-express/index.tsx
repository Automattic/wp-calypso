import {
	Button,
	FormStatus,
	PaymentProcessorResponseType,
	TransactionStatus,
	useFormStatus,
	useRegisterPaymentMethodLoading,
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
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { PaymentRequestOptions, StripeConfiguration } from '@automattic/calypso-stripe';
import type { PaymentMethod, PaymentMethodSubmitButtonProps } from '@automattic/composite-checkout';
import type { CartKey } from '@automattic/shopping-cart';
import type {
	Stripe,
	StripeElementsOptionsMode,
	StripeExpressCheckoutElementClickEvent,
	StripeExpressCheckoutElementConfirmEvent,
	StripeExpressCheckoutElementOptions,
} from '@stripe/stripe-js';

const debug = debugFactory( 'calypso:checkout:apple-pay-express' );

const APPLE_PAY_ID = 'apple-pay';

// How long checkout holds back the payment method list for Stripe to say
// whether Apple Pay is available.
const LOADING_TIMEOUT_MS = 5000;

// How long a payment waits for a cart reload to finish before it gives up.
const CART_RELOAD_TIMEOUT_MS = 10000;

// Stripe makes its frame a little wider than the button, and Calypso caps every
// iframe at 100%, which would cut the button short.
const ElementWrapper = styled.div`
	iframe {
		max-width: none;
	}
`;

const ELEMENTS_OPTIONS = {
	mode: 'payment',
	setupFutureUsage: 'off_session',
	paymentMethodCreation: 'manual',
	paymentMethodTypes: [ 'card' ],
} satisfies Partial< StripeElementsOptionsMode >;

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
	onLoaded,
}: {
	stripeConfiguration: StripeConfiguration;
	paymentRequestOptions: PaymentRequestOptions;
	onLoaded: () => void;
} & PaymentMethodSubmitButtonProps ) {
	const { __ } = useI18n();
	const stripe = useStripe();
	const elements = useElements();
	const { formStatus } = useFormStatus();
	const { transactionStatus, setTransactionError } = useTransactionStatus();
	const togglePaymentMethod = useTogglePaymentMethod();
	const [ isAvailable, setIsAvailable ] = useState< boolean | undefined >();

	useEffect( () => {
		if ( isAvailable !== undefined ) {
			togglePaymentMethod( APPLE_PAY_ID, isAvailable );
		}
	}, [ isAvailable, togglePaymentMethod ] );

	// Separate from the toggle, which changes on every render and would
	// restart the timer.
	useEffect( () => {
		if ( isAvailable !== undefined ) {
			onLoaded();
			return;
		}
		// Checkout waits for a loading method with no time limit, so stop
		// holding the list back if Stripe never answers.
		const timer = setTimeout( onLoaded, LOADING_TIMEOUT_MS );
		return () => clearTimeout( timer );
	}, [ isAvailable, onLoaded ] );

	// The payment sheet can stay open while checkout changes behind it, so the
	// handlers need the current values, even after awaiting.
	const priceKey = getPriceKey( paymentRequestOptions );
	const isCartReloading = formStatus === FormStatus.VALIDATING;
	const latest = useRef( { disabled, onClick, priceKey, isCartReloading } );
	const [ cartReloadWaiters ] = useState( () => new Set< () => void >() );
	useLayoutEffect( () => {
		latest.current = { disabled, onClick, priceKey, isCartReloading };
		if ( ! isCartReloading ) {
			cartReloadWaiters.forEach( ( stopWaiting ) => stopWaiting() );
		}
	} );
	// A cart that becomes free unmounts this button, which would leave the
	// values above out of date.
	const isMounted = useRef( false );
	useLayoutEffect( () => {
		isMounted.current = true;
		return () => {
			isMounted.current = false;
			cartReloadWaiters.forEach( ( stopWaiting ) => stopWaiting() );
		};
	}, [ cartReloadWaiters ] );
	// Checkout starts a transaction only once its own form checks have passed.
	const hasTransactionStarted = useRef( false );
	useLayoutEffect( () => {
		if ( transactionStatus !== TransactionStatus.NOT_STARTED ) {
			hasTransactionStarted.current = true;
		}
	}, [ transactionStatus ] );

	// When checkout's own form checks fail (terms not accepted, say), it returns
	// an error without starting the payment or showing one, and the sheet is
	// gone by now. Whether the payment started is only certain once checkout
	// has re-rendered, so decide here rather than straight after paying.
	const [ hasPaymentFailed, setHasPaymentFailed ] = useState( false );
	useEffect( () => {
		if ( ! hasPaymentFailed ) {
			return;
		}
		setHasPaymentFailed( false );
		if ( ! hasTransactionStarted.current ) {
			// Checkout's own message is a fallback not meant for buyers.
			setTransactionError( __( 'Please check the details above, then pay again.' ) );
		}
	}, [ hasPaymentFailed, setTransactionError, __ ] );

	const approvedPriceKey = useRef< string | null >( null );
	const isConfirming = useRef( false );

	// Checkout disables payment while the cart reloads, which it does when the
	// window gets focus back, as it can after paying with a phone. That's no
	// reason to fail: wait for it, then check the total hasn't changed.
	const waitForCartReload = async () => {
		if ( ! latest.current.isCartReloading || ! isMounted.current ) {
			return;
		}
		let stopWaiting = () => {};
		const reloaded = new Promise< void >( ( resolve ) => ( stopWaiting = resolve ) );
		cartReloadWaiters.add( stopWaiting );
		const timer = setTimeout( stopWaiting, CART_RELOAD_TIMEOUT_MS );
		await reloaded;
		clearTimeout( timer );
		cartReloadWaiters.delete( stopWaiting );
	};

	const canConfirm = async () => {
		await waitForCartReload();
		return (
			isMounted.current &&
			! latest.current.disabled &&
			latest.current.priceKey === approvedPriceKey.current
		);
	};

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
		if ( ! stripe || ! elements || ! ( await canConfirm() ) ) {
			failSheet( event );
			return;
		}
		try {
			const { error } = await elements.submit();
			if ( error || ! ( await canConfirm() ) ) {
				failSheet( event, error?.message );
				return;
			}
			return await stripe.createPaymentMethod( { elements } );
		} catch ( error ) {
			debug( 'creating the payment method failed', error );
			failSheet( event );
		}
	};

	const handleConfirm = async ( event: StripeExpressCheckoutElementConfirmEvent ) => {
		if ( isConfirming.current ) {
			return;
		}
		isConfirming.current = true;
		try {
			const result = await createPaymentMethod( event );
			if ( ! result ) {
				return;
			}

			// Stripe has closed the sheet by now, with or without an error.
			const { paymentMethod, error } = result;
			if ( error || ! ( await canConfirm() ) ) {
				showError( error?.message );
				return;
			}
			const { onClick: processPayment } = latest.current;
			if ( ! processPayment ) {
				showError();
				return;
			}

			hasTransactionStarted.current = false;
			const response = await processPayment( {
				stripe,
				paymentMethodToken: paymentMethod.id,
				name: event.billingDetails?.name ?? paymentMethod.billing_details.name ?? '',
				stripeConfiguration,
				applePayFlow: 'qr_code',
			} );
			if ( response.type === PaymentProcessorResponseType.ERROR ) {
				setHasPaymentFailed( true );
			}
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
	// Stripe doesn't accept a zero amount for a payment.
	const canPay = Boolean( paymentRequestOptions && currency && amount > 0 );

	// Checkout holds back the payment method list until this has loaded, so
	// that the list doesn't change under a buyer who is typing card details.
	// This lives here, as the button itself goes when the cart becomes free.
	const [ hasLoaded, setHasLoaded ] = useState( false );
	const handleLoaded = useCallback( () => setHasLoaded( true ), [] );
	useRegisterPaymentMethodLoading( APPLE_PAY_ID, canPay && ! hasLoaded );

	if ( ! canPay || ! paymentRequestOptions || ! currency ) {
		return null;
	}

	// `Elements` compares options by value, so a new object each render is fine.
	return (
		<Elements
			key={ stripeConfiguration.public_key }
			stripe={ stripe }
			options={ { ...ELEMENTS_OPTIONS, amount, currency } }
		>
			<ApplePayExpressButton
				stripeConfiguration={ stripeConfiguration }
				paymentRequestOptions={ paymentRequestOptions }
				disabled={ disabled }
				onClick={ onClick }
				onLoaded={ handleLoaded }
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
