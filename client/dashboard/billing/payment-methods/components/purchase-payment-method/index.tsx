import { useNavigate } from '@tanstack/react-router';
import { Button } from '@wordpress/components';
import { __, sprintf, _x } from '@wordpress/i18n';
import { Stack } from '@wordpress/ui';
import { billingPurchasePaymentMethodChangeRoute } from '../../../../app-dotcom/routes/me/billing/purchases/purchase/payment-method/change/route';
import RouterLink from '../../../../components/router-link';
import {
	isExpiredWithNoAutoRenewAttemptsLeft,
	isAkismetFreeProduct,
	isRemoved,
	mightStillAutoRenew,
	isA4ABillingDragonPurchase,
	isOneTimePurchase,
	isGiftedPlanPurchase,
	isReceivedGiftStillPrepaid,
} from '../../../../utils/purchase';
import { PaymentMethodImage } from '../payment-method-image';
import type { Purchase } from '@automattic/api-core';
import type { ReactNode } from 'react';

import './style.scss';

export function PurchasePaymentMethod( {
	purchase,
	isSiteMissing,
	showUpdateButton,
	compact = false,
	notice,
}: {
	purchase: Purchase;
	isSiteMissing?: boolean;
	showUpdateButton?: boolean;

	/**
	 * Show only a card's last four digits, for a narrow column like the
	 * purchases list's.
	 */
	compact?: boolean;

	/**
	 * Shown beside the payment method, and only where there is one to show:
	 * on its own it would be a note about nothing.
	 */
	notice?: ReactNode;
} ) {
	const navigate = useNavigate();
	if ( isGiftedPlanPurchase( purchase ) ) {
		return __( 'None kept. No renewal' );
	}

	if ( isReceivedGiftStillPrepaid( purchase ) ) {
		return __( 'None' );
	}

	if ( purchase.expiry_status === 'included' ) {
		return __( 'Included with Plan' );
	}

	if ( purchase.is_iap_purchase ) {
		return (
			<div>
				<span>{ __( 'In-App Purchase' ) }</span>
			</div>
		);
	}

	if (
		isRemoved( purchase ) ||
		isOneTimePurchase( purchase ) ||
		isExpiredWithNoAutoRenewAttemptsLeft( purchase ) ||
		( purchase.partner_name && ! isA4ABillingDragonPurchase( purchase ) ) ||
		isAkismetFreeProduct( purchase ) ||
		( isSiteMissing && ! purchase.is_domain && ! isA4ABillingDragonPurchase( purchase ) )
	) {
		return null;
	}

	if ( ! purchase.is_rechargeable ) {
		return (
			<Stack gap="sm" align="center" justify="flex-start">
				<RouterLink
					to={ billingPurchasePaymentMethodChangeRoute.fullPath }
					params={ { purchaseId: purchase.ID } }
				>
					{ __( 'Add payment method' ) }
				</RouterLink>
				{ mightStillAutoRenew( purchase ) && notice }
			</Stack>
		);
	}

	if ( ! mightStillAutoRenew( purchase ) ) {
		return null;
	}

	if ( purchase.payment_type === 'credit_card' && purchase.payment_card_id ) {
		const paymentMethodType = purchase.payment_card_display_brand
			? purchase.payment_card_display_brand
			: purchase.payment_card_type || purchase.payment_card_processor || '';

		const maskedCardNumber = compact
			? sprintf(
					/** Translators: %s is last four digits of card number */
					_x( '**** %s', 'Masked credit card number' ),
					purchase.payment_details ?? ''
				)
			: sprintf(
					/** Translators: %s is last four digits of card number */
					_x( '**** **** **** %s', 'Long-form masked credit card number.' ),
					purchase.payment_details ?? ''
				);

		return (
			<Stack
				gap="sm"
				align="center"
				justify="space-between"
				className="purchase-payment-method__wrapper"
			>
				<Stack gap="sm" align="center" justify="flex-start">
					<PaymentMethodImage paymentMethodType={ paymentMethodType } />
					<span>{ maskedCardNumber }</span>
					{ notice }
				</Stack>
				{ showUpdateButton && (
					<Button
						className="purchase-payment-method__update"
						aria-label={ __( 'Update payment method' ) }
						variant="secondary"
						size="compact"
						onClick={ () => {
							navigate( {
								to: billingPurchasePaymentMethodChangeRoute.fullPath,
								params: { purchaseId: purchase.ID },
							} );
						} }
					>
						{ _x( 'Update', 'Change the payment method used for this purchase' ) }
					</Button>
				) }
			</Stack>
		);
	}

	if ( purchase.payment_type === 'paypal' ) {
		return (
			<Stack
				gap="sm"
				align="center"
				justify="space-between"
				className="purchase-payment-method__wrapper"
			>
				<Stack gap="sm" align="center" justify="flex-start">
					<PaymentMethodImage paymentMethodType={ purchase.payment_type } />
					<span>PayPal { purchase.payment_name }</span>
					{ notice }
				</Stack>
				{ showUpdateButton && (
					<Button
						className="purchase-payment-method__update"
						aria-label={ __( 'Update payment method' ) }
						variant="secondary"
						size="compact"
						onClick={ () => {
							navigate( {
								to: billingPurchasePaymentMethodChangeRoute.fullPath,
								params: { purchaseId: purchase.ID },
							} );
						} }
					>
						{ _x( 'Update', 'Change the payment method used for this purchase' ) }
					</Button>
				) }
			</Stack>
		);
	}

	if ( purchase.payment_type === 'upi' ) {
		return (
			<Stack gap="sm" align="center" justify="flex-start">
				<PaymentMethodImage paymentMethodType={ purchase.payment_type } />
				{ notice }
			</Stack>
		);
	}

	return null;
}
