import { isEnabled } from '@automattic/calypso-config';
import { useShoppingCart } from '@automattic/shopping-cart';
import {
	createApplePayMethod,
	createGooglePayMethod,
	createBancontactMethod,
	createBlikMethod,
	createP24Method,
	createEpsMethod,
	createIdealMethod,
	createSofortMethod,
	createAlipayMethod,
	createStripeUpiMethod,
	createStripeGopayMethod,
	isValueTruthy,
	translateCheckoutPaymentMethodToWpcomPaymentMethod,
	type StoredPaymentMethod,
	type ContactDetailsType,
} from '@automattic/wpcom-checkout';
import { useMemo } from 'react';
import { CheckoutSubmitButtonContent } from '../../components/checkout-submit-button-content';
import { contactDetailsStore } from '../../lib/checkout-stores';
import { createApplePayExpressMethod } from '../../payment-methods/apple-pay-express';
import {
	createCreditCardPaymentMethodStore,
	createCreditCardMethod,
} from '../../payment-methods/credit-card';
import { createFreePaymentMethod } from '../../payment-methods/free-purchase';
import { createPayPal } from '../../payment-methods/paypal-js';
import {
	createPixPaymentMethod,
	createPixAutomaticoPaymentMethod,
} from '../../payment-methods/pix';
import { createStripeWalletMethod } from '../../payment-methods/stripe-wallet';
import { createWeChatMethod } from '../../payment-methods/wechat';
import useCreateExistingCards from './use-create-existing-cards';
import useCreateExistingPayPalPPCP from './use-create-existing-paypal-ppcp';
import type { StripeConfiguration, StripeLoadingError } from '@automattic/calypso-stripe';
import type { PaymentMethod } from '@automattic/composite-checkout';
import type { CartKey } from '@automattic/shopping-cart';
import type { Stripe } from '@stripe/stripe-js';
import type { ReactNode } from 'react';

export { useCreateExistingCards };
export { default as useCreateExistingPayPalPPCP } from './use-create-existing-paypal-ppcp';

export function useCreatePayPalPPCP( {
	hasExistingPayPalPPCPMethods,
}: {
	hasExistingPayPalPPCPMethods?: boolean;
} = {} ): PaymentMethod | null {
	return useMemo(
		() => createPayPal( { hasExistingPayPalPPCPMethods } ),
		[ hasExistingPayPalPPCPMethods ]
	);
}

export function useCreateCreditCard( {
	currency,
	isStripeLoading,
	stripeLoadingError,
	shouldUseEbanx,
	shouldShowTaxFields,
	submitButtonContent,
	initialUseForAllSubscriptions,
	allowUseForAllSubscriptions,
	hasExistingCardMethods,
	shouldHideCardholderName,
}: {
	currency: string | null;
	isStripeLoading: boolean;
	stripeLoadingError: StripeLoadingError;
	shouldUseEbanx: boolean;
	shouldShowTaxFields?: boolean;
	submitButtonContent: ReactNode;
	initialUseForAllSubscriptions?: boolean;
	allowUseForAllSubscriptions?: boolean;
	hasExistingCardMethods?: boolean;
	shouldHideCardholderName?: boolean;
} ): PaymentMethod | null {
	const shouldLoadStripeMethod = ! isStripeLoading && ! stripeLoadingError;
	// The name from the contact details only. When there isn't one (a
	// billing-only cart has no name fields), the card form asks for it, as
	// today's checkout does.
	const getCardholderName = useMemo(
		() =>
			shouldHideCardholderName && ! shouldUseEbanx
				? () => {
						const { firstName, lastName } = contactDetailsStore.get();
						return [ firstName?.value, lastName?.value ].filter( Boolean ).join( ' ' );
					}
				: undefined,
		[ shouldHideCardholderName, shouldUseEbanx ]
	);
	const stripePaymentMethodStore = useMemo(
		() =>
			createCreditCardPaymentMethodStore( {
				initialUseForAllSubscriptions,
				allowUseForAllSubscriptions,
			} ),
		[ initialUseForAllSubscriptions, allowUseForAllSubscriptions ]
	);

	const stripeMethod = useMemo(
		() =>
			shouldLoadStripeMethod
				? createCreditCardMethod( {
						currency,
						store: stripePaymentMethodStore,
						shouldUseEbanx,
						shouldShowTaxFields,
						submitButtonContent,
						allowUseForAllSubscriptions,
						hasExistingCardMethods,
						getCardholderName,
					} )
				: null,
		[
			currency,
			shouldLoadStripeMethod,
			stripePaymentMethodStore,
			shouldUseEbanx,
			shouldShowTaxFields,
			submitButtonContent,
			allowUseForAllSubscriptions,
			hasExistingCardMethods,
			getCardholderName,
		]
	);
	return stripeMethod;
}

function useCreatePix(): PaymentMethod | null {
	return useMemo(
		() =>
			createPixPaymentMethod( {
				submitButtonContent: <CheckoutSubmitButtonContent />,
			} ),
		[]
	);
}

function useCreatePixAutomatico(): PaymentMethod | null {
	return useMemo(
		() =>
			createPixAutomaticoPaymentMethod( {
				submitButtonContent: <CheckoutSubmitButtonContent />,
			} ),
		[]
	);
}

function useCreateAlipay( {
	isStripeLoading,
	stripeLoadingError,
}: {
	isStripeLoading: boolean;
	stripeLoadingError: StripeLoadingError;
} ): PaymentMethod | null {
	const shouldLoad = ! isStripeLoading && ! stripeLoadingError;
	return useMemo(
		() =>
			shouldLoad
				? createAlipayMethod( {
						submitButtonContent: <CheckoutSubmitButtonContent />,
					} )
				: null,
		[ shouldLoad ]
	);
}

function useCreateP24( {
	isStripeLoading,
	stripeLoadingError,
}: {
	isStripeLoading: boolean;
	stripeLoadingError: StripeLoadingError;
} ): PaymentMethod | null {
	const shouldLoad = ! isStripeLoading && ! stripeLoadingError;
	return useMemo(
		() =>
			shouldLoad
				? createP24Method( {
						submitButtonContent: <CheckoutSubmitButtonContent />,
					} )
				: null,
		[ shouldLoad ]
	);
}

function useCreateBancontact( {
	isStripeLoading,
	stripeLoadingError,
}: {
	isStripeLoading: boolean;
	stripeLoadingError: StripeLoadingError;
} ): PaymentMethod | null {
	const shouldLoad = ! isStripeLoading && ! stripeLoadingError;
	return useMemo(
		() =>
			shouldLoad
				? createBancontactMethod( {
						submitButtonContent: <CheckoutSubmitButtonContent />,
					} )
				: null,
		[ shouldLoad ]
	);
}

function useCreateWeChat( {
	isStripeLoading,
	stripeLoadingError,
}: {
	isStripeLoading: boolean;
	stripeLoadingError: StripeLoadingError;
} ): PaymentMethod | null {
	const shouldLoad = ! isStripeLoading && ! stripeLoadingError;
	return useMemo( () => ( shouldLoad ? createWeChatMethod() : null ), [ shouldLoad ] );
}

function useCreateIdeal( {
	isStripeLoading,
	stripeLoadingError,
}: {
	isStripeLoading: boolean;
	stripeLoadingError: StripeLoadingError;
} ): PaymentMethod | null {
	const shouldLoad = ! isStripeLoading && ! stripeLoadingError;
	return useMemo(
		() =>
			shouldLoad
				? createIdealMethod( {
						submitButtonContent: <CheckoutSubmitButtonContent />,
					} )
				: null,
		[ shouldLoad ]
	);
}

function useCreateBlik( {
	isStripeLoading,
	stripeLoadingError,
}: {
	isStripeLoading: boolean;
	stripeLoadingError: StripeLoadingError;
} ): PaymentMethod | null {
	// BLIK availability is gated server-side in WPCOM_Billing_Stripe_Redirect::get_active_payment_methods,
	// which filters BLIK out of the cart's allowed_payment_methods unless the request is sandboxed.
	// No additional client gate is needed.
	const shouldLoad = ! isStripeLoading && ! stripeLoadingError;
	return useMemo(
		() =>
			shouldLoad
				? createBlikMethod( {
						submitButtonContent: <CheckoutSubmitButtonContent />,
					} )
				: null,
		[ shouldLoad ]
	);
}

function useCreateSofort( {
	isStripeLoading,
	stripeLoadingError,
}: {
	isStripeLoading: boolean;
	stripeLoadingError: StripeLoadingError;
} ): PaymentMethod | null {
	const shouldLoad = ! isStripeLoading && ! stripeLoadingError;
	return useMemo(
		() =>
			shouldLoad
				? createSofortMethod( {
						submitButtonContent: <CheckoutSubmitButtonContent />,
					} )
				: null,
		[ shouldLoad ]
	);
}

function useCreateEps( {
	isStripeLoading,
	stripeLoadingError,
}: {
	isStripeLoading: boolean;
	stripeLoadingError: StripeLoadingError;
} ): PaymentMethod | null {
	const shouldLoad = ! isStripeLoading && ! stripeLoadingError;
	return useMemo(
		() =>
			shouldLoad
				? createEpsMethod( {
						submitButtonContent: <CheckoutSubmitButtonContent />,
					} )
				: null,
		[ shouldLoad ]
	);
}

function useCreateFree() {
	return useMemo( createFreePaymentMethod, [] );
}

// Browsers with Apple's own payment API (Safari) keep the button that uses it.
function shouldUseApplePayExpress(): boolean {
	return (
		isEnabled( 'checkout/apple-pay-all-browsers' ) &&
		typeof window !== 'undefined' &&
		! ( 'ApplePaySession' in window )
	);
}

function useCreateApplePay( {
	isStripeLoading,
	stripeLoadingError,
	stripeConfiguration,
	stripe,
	cartKey,
	isExpress,
}: {
	isStripeLoading: boolean;
	stripeLoadingError: StripeLoadingError;
	stripeConfiguration: StripeConfiguration | null;
	stripe: Stripe | null;
	cartKey: CartKey | undefined;
	isExpress: boolean;
} ): PaymentMethod | null {
	const isStripeReady = ! isStripeLoading && ! stripeLoadingError && stripe && stripeConfiguration;
	const shouldCreateApplePayMethod = isStripeReady;

	const applePayMethod = useMemo( () => {
		if ( ! shouldCreateApplePayMethod || ! stripe || ! stripeConfiguration || ! cartKey ) {
			return null;
		}
		return isExpress
			? createApplePayExpressMethod( { stripe, stripeConfiguration, cartKey } )
			: createApplePayMethod( stripe, stripeConfiguration, cartKey );
	}, [ shouldCreateApplePayMethod, stripe, stripeConfiguration, cartKey, isExpress ] );

	return applePayMethod;
}

function useCreateGooglePay( {
	isStripeLoading,
	stripeLoadingError,
	stripeConfiguration,
	stripe,
	cartKey,
}: {
	isStripeLoading: boolean;
	stripeLoadingError: StripeLoadingError;
	stripeConfiguration: StripeConfiguration | null;
	stripe: Stripe | null;
	cartKey: CartKey | undefined;
} ): PaymentMethod | null {
	const isStripeReady = ! isStripeLoading && ! stripeLoadingError && stripe && stripeConfiguration;

	return useMemo( () => {
		return isStripeReady && stripe && stripeConfiguration && cartKey
			? createGooglePayMethod( stripe, stripeConfiguration, cartKey )
			: null;
	}, [ stripe, stripeConfiguration, isStripeReady, cartKey ] );
}

function useCreateStripeUpi( {
	isStripeLoading,
	stripeLoadingError,
}: {
	isStripeLoading: boolean;
	stripeLoadingError: StripeLoadingError;
} ): PaymentMethod | null {
	const shouldLoad =
		! isStripeLoading && ! stripeLoadingError && isEnabled( 'checkout/stripe-upi' );
	return useMemo(
		() =>
			shouldLoad
				? createStripeUpiMethod( {
						submitButtonContent: <CheckoutSubmitButtonContent />,
						contactDetails: contactDetailsStore,
					} )
				: null,
		[ shouldLoad ]
	);
}

function useCreateStripeGopay(): PaymentMethod | null {
	return useMemo(
		() => createStripeGopayMethod( { submitButtonContent: <CheckoutSubmitButtonContent /> } ),
		[]
	);
}

function useCreateStripeWallet( {
	isStripeLoading,
	stripeLoadingError,
	stripeConfiguration,
	stripe,
	responseCart,
}: {
	isStripeLoading: boolean;
	stripeLoadingError: StripeLoadingError;
	stripeConfiguration: StripeConfiguration | null;
	stripe: Stripe | null;
	responseCart: ReturnType< typeof useShoppingCart >[ 'responseCart' ];
} ): PaymentMethod | null {
	const isReady =
		! isStripeLoading &&
		! stripeLoadingError &&
		stripe &&
		stripeConfiguration &&
		isEnabled( 'checkout/stripe-wallet' );

	return useMemo( () => {
		return isReady && stripe && stripeConfiguration
			? createStripeWalletMethod( { stripe, stripeConfiguration, responseCart } )
			: null;
	}, [ isReady, stripe, stripeConfiguration, responseCart ] );
}

/**
 * Create all possible payment methods.
 *
 * Note that this does not check the available/allowed payment methods list
 * (with one exception for Ebanx since it shares a payment method with Stripe
 * credit cards and we need to know which one to create).
 *
 * That check is done using `filterAppropriatePaymentMethods()` elsewhere since
 * it may change while checkout is already loaded and many payment methods
 * cannot easily be created more than once. The only reason this function
 * should not create a payment method is if it's not possible (eg: if a
 * dependent JS library is not loaded or if Apple Pay is not available).
 */
export default function useCreatePaymentMethods( {
	cartKey,
	contactDetailsType,
	currentTaxCountryCode,
	isStripeLoading,
	stripeLoadingError,
	stripeConfiguration,
	stripe,
	storedCards,
	shouldHideCardholderName,
}: {
	cartKey: CartKey;
	contactDetailsType: ContactDetailsType;
	currentTaxCountryCode: string | undefined;
	isStripeLoading: boolean;
	stripeLoadingError: StripeLoadingError;
	stripeConfiguration: StripeConfiguration | null;
	stripe: Stripe | null;
	storedCards: StoredPaymentMethod[];
	shouldHideCardholderName?: boolean;
} ): PaymentMethod[] {
	const { responseCart } = useShoppingCart( cartKey );
	const { currency } = responseCart;

	const idealMethod = useCreateIdeal( {
		isStripeLoading,
		stripeLoadingError,
	} );

	const blikMethod = useCreateBlik( {
		isStripeLoading,
		stripeLoadingError,
	} );

	const pixMethod = useCreatePix();
	const pixAutomaticoMethod = useCreatePixAutomatico();
	const alipayMethod = useCreateAlipay( {
		isStripeLoading,
		stripeLoadingError,
	} );

	const p24Method = useCreateP24( {
		isStripeLoading,
		stripeLoadingError,
	} );

	const bancontactMethod = useCreateBancontact( {
		isStripeLoading,
		stripeLoadingError,
	} );

	const epsMethod = useCreateEps( {
		isStripeLoading,
		stripeLoadingError,
	} );

	const sofortMethod = useCreateSofort( {
		isStripeLoading,
		stripeLoadingError,
	} );

	const wechatMethod = useCreateWeChat( {
		isStripeLoading,
		stripeLoadingError,
	} );

	const existingCardMethods = useCreateExistingCards( {
		isStripeLoading,
		stripeLoadingError,
		storedCards,
		submitButtonContent: ( card ) => <CheckoutSubmitButtonContent last4={ card.card_last_4 } />,
	} );

	const existingPayPalPPCPMethods = useCreateExistingPayPalPPCP( {
		storedPaymentMethods: storedCards,
		submitButtonContent: <CheckoutSubmitButtonContent />,
	} );

	const hasExistingCardMethods = existingCardMethods && existingCardMethods.length > 0;
	const hasExistingPayPalPPCPMethods =
		existingPayPalPPCPMethods && existingPayPalPPCPMethods.length > 0;

	const paypalPPCPMethod = useCreatePayPalPPCP( { hasExistingPayPalPPCPMethods } );

	const shouldUseEbanx = responseCart.allowed_payment_methods.includes(
		translateCheckoutPaymentMethodToWpcomPaymentMethod( 'ebanx' ) ?? ''
	);
	const allowUseForAllSubscriptions = true;
	// Normally checkout will get the tax contact information from the contact
	// step. However, if the contact step is not shown, we need to collect it
	// in the credit card form instead.
	const shouldShowTaxFields = contactDetailsType === 'none';
	const stripeMethod = useCreateCreditCard( {
		currency,
		shouldShowTaxFields,
		isStripeLoading,
		stripeLoadingError,
		shouldUseEbanx,
		allowUseForAllSubscriptions,
		submitButtonContent: <CheckoutSubmitButtonContent />,
		hasExistingCardMethods,
		shouldHideCardholderName,
	} );

	const freePaymentMethod = useCreateFree();

	const isApplePayExpress = shouldUseApplePayExpress();
	const applePayMethod = useCreateApplePay( {
		isStripeLoading,
		stripeLoadingError,
		stripeConfiguration,
		stripe,
		cartKey,
		isExpress: isApplePayExpress,
	} );

	const googlePayMethod = useCreateGooglePay( {
		isStripeLoading,
		stripeLoadingError,
		stripeConfiguration,
		stripe,
		cartKey,
	} );

	const stripeUpiMethod = useCreateStripeUpi( {
		isStripeLoading,
		stripeLoadingError,
	} );

	const stripeGopayMethod = useCreateStripeGopay();

	const stripeWalletMethod = useCreateStripeWallet( {
		isStripeLoading,
		stripeLoadingError,
		stripeConfiguration,
		stripe,
		responseCart,
	} );

	// In Germany, PayPal is the preferred option, so we display it before
	// credit cards. See https://wp.me/pxLjZ-9aA
	const shouldPreferPayPal = currentTaxCountryCode?.toUpperCase() === 'DE';
	const cardAndPayPalMethods = shouldPreferPayPal
		? [ paypalPPCPMethod, stripeMethod, freePaymentMethod ]
		: [ stripeMethod, freePaymentMethod, paypalPPCPMethod ];

	// The order of this array is the order that Payment Methods will be
	// displayed in Checkout, although not all payment methods here will be
	// listed; the list of allowed payment methods is returned by the shopping
	// cart which will be used to filter this list in
	// `filterAppropriatePaymentMethods()`.
	return [
		...existingCardMethods,
		...existingPayPalPPCPMethods,
		stripeWalletMethod,
		! isApplePayExpress && applePayMethod,
		googlePayMethod,
		stripeUpiMethod,
		stripeGopayMethod,
		...cardAndPayPalMethods,
		// Nearly every desktop browser offers this one, and checkout selects the
		// first available method, so it goes after the usual defaults.
		isApplePayExpress && applePayMethod,
		idealMethod,
		blikMethod,
		sofortMethod,
		pixMethod,
		pixAutomaticoMethod,
		alipayMethod,
		p24Method,
		epsMethod,
		wechatMethod,
		bancontactMethod,
	].filter( isValueTruthy );
}
