import { allowedPaymentMethodsQuery, userPaymentMethodsQuery } from '@automattic/api-queries';
import { useStripe } from '@automattic/calypso-stripe';
import { useQuery } from '@tanstack/react-query';
import { __ } from '@wordpress/i18n';
import { useMemo } from 'react';
import getPaymentMethodIdFromPayment from '../utils/get-payment-method-id-from-payment';
import { isValueTruthy } from '../utils/is-value-truthy';
import { PaymentMethodSelectorSubmitButtonContent } from '../utils/payment-method-selector-submit-button-content';
import { translateCheckoutPaymentMethodToWpcomPaymentMethod } from '../utils/translate-payment-method-names';
import { useCreateCreditCard } from './use-create-credit-card';
import { useCreateExistingPayPalPPCP } from './use-create-existing-paypal-ppcp';
import { useCreateExistingCards } from './use-create-payment-methods';
import { useCreatePayPalExpress } from './use-create-paypal-express';
import type { Purchase } from '@automattic/api-core';
import type { PaymentMethod } from '@automattic/composite-checkout';

/**
 * Hook to create the payment method objects required by the
 * PaymentMethodSelector for assigning payment methods to existing
 * subscriptions.
 *
 * Payment methods created for checkout use a quite different hook although a
 * similar system.
 */
export function useCreateAssignablePaymentMethods( purchase?: Purchase ): PaymentMethod[] {
	const { isStripeLoading, stripeLoadingError } = useStripe();

	const { data: allowedPaymentMethods, error: allowedPaymentMethodsError } = useQuery(
		allowedPaymentMethodsQuery()
	);

	const { data: storedCards = [] } = useQuery( userPaymentMethodsQuery( { type: 'card' } ) );
	const { data: storedPaypalTokens = [] } = useQuery(
		userPaymentMethodsQuery( { type: 'vault-token' } )
	);

	const existingCardMethods = useCreateExistingCards( {
		isStripeLoading,
		stripeLoadingError,
		storedCards,
		submitButtonContent: (
			<PaymentMethodSelectorSubmitButtonContent text={ __( 'Use this card' ) } />
		),
		allowEditingTaxInfo: true,
		isTaxInfoRequired: true,
	} );

	const hasExistingCardMethods = existingCardMethods && existingCardMethods.length > 0;

	const existingPayPalPPCPMethods = useCreateExistingPayPalPPCP( {
		storedPaymentMethods: storedPaypalTokens,
		submitButtonContent: (
			<PaymentMethodSelectorSubmitButtonContent text={ __( 'Use this PayPal account' ) } />
		),
	} );

	const creditCardMethod = useCreateCreditCard( {
		currency: purchase?.currency_code,
		isStripeLoading,
		stripeLoadingError,
		hasExistingCardMethods,
		allowUseForAllSubscriptions: true,
		defaultToUseForAllSubscriptions: false,
	} );

	const currentPaymentMethodId = purchase ? getPaymentMethodIdFromPayment( purchase ) : null;
	const hasExistingPayPalPPCPMethods =
		existingPayPalPPCPMethods && existingPayPalPPCPMethods.length > 0;
	const payPalExpressMethod = useCreatePayPalExpress( {
		labelText:
			currentPaymentMethodId === 'paypal-existing' || hasExistingPayPalPPCPMethods
				? String( __( 'New PayPal account' ) )
				: String( __( 'PayPal' ) ),
	} );

	const paymentMethods = useMemo(
		() =>
			[
				...existingCardMethods,
				...existingPayPalPPCPMethods,
				creditCardMethod,
				payPalExpressMethod,
			]
				.filter( isValueTruthy )
				.filter( ( method ) => {
					// If there's an error fetching allowed payment methods, just allow all of them.
					if ( allowedPaymentMethodsError ) {
						return true;
					}
					const paymentMethodName = translateCheckoutPaymentMethodToWpcomPaymentMethod( method.id );
					return paymentMethodName && allowedPaymentMethods?.includes( paymentMethodName );
				} ),
		[
			existingCardMethods,
			existingPayPalPPCPMethods,
			creditCardMethod,
			payPalExpressMethod,
			allowedPaymentMethods,
			allowedPaymentMethodsError,
		]
	);

	if ( allowedPaymentMethods === undefined ) {
		return [];
	}

	return paymentMethods;
}
