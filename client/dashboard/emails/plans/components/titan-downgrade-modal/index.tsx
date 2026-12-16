import { formatCurrency } from '@automattic/number-formatters';
import { createInterpolateElement } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import { useLocale } from '../../../../app/locale';
import { billingPurchasePaymentMethodChangeRoute } from '../../../../app-dotcom/routes/me/billing/purchases/purchase/payment-method/change/route';
import ConfirmModal from '../../../../components/confirm-modal';
import RouterLink from '../../../../components/router-link';
import { formatDate } from '../../../../utils/datetime';
import { getTitanTierName } from '../../../utils/titan-tiers';
import type { TitanPlanTier } from '../../../types';
import type { TitanDowngradeMode } from '../../hooks/use-titan-downgrade';

export interface PendingTitanDowngrade {
	tier: TitanPlanTier;
	toProductId: number;
}

export function TitanDowngradeModal( {
	pendingDowngrade,
	currentTier,
	mode,
	refundAmount,
	currencyCode,
	renewDate,
	purchaseId,
	isRechargeable,
	isBusy,
	onCancel,
	onConfirm,
}: {
	pendingDowngrade: PendingTitanDowngrade | null;
	currentTier: TitanPlanTier;
	mode: TitanDowngradeMode;
	/** Refund for this target, in the currency's main unit. Zero when none applies. */
	refundAmount: number;
	currencyCode: string;
	/** ISO date of the next renewal, when one is scheduled. */
	renewDate?: string;
	purchaseId?: number;
	// Whether the subscription has a payment method that can be charged.
	isRechargeable: boolean;
	isBusy: boolean;
	onCancel: () => void;
	onConfirm: () => void;
} ) {
	const locale = useLocale();

	if ( ! pendingDowngrade ) {
		return null;
	}

	const currentPlanName = getTitanTierName( currentTier );
	const targetPlanName = getTitanTierName( pendingDowngrade.tier );
	const isInstant = mode === 'instant';
	const refundText =
		refundAmount > 0 ? formatCurrency( refundAmount, currencyCode, { stripZeros: true } ) : null;
	const renewalDate = renewDate
		? formatDate( new Date( renewDate ), locale, { dateStyle: 'long' } )
		: null;

	// Each message states what happens to the customer's money.
	const description = ( () => {
		if ( isInstant ) {
			return refundText
				? sprintf(
						/* translators: %1$s is the current email plan name, %2$s the plan being switched to, %3$s a refunded amount such as "$18". */
						__(
							'Your plan will change from %1$s to %2$s right away, and you will be refunded %3$s.'
						),
						currentPlanName,
						targetPlanName,
						refundText
					)
				: sprintf(
						/* translators: %1$s is the current email plan name, %2$s the plan being switched to. */
						__( 'Your plan will change from %1$s to %2$s right away.' ),
						currentPlanName,
						targetPlanName
					);
		}

		return renewalDate
			? sprintf(
					/* translators: %1$s is the current email plan name, %2$s the plan being switched to, %3$s a date such as "January 1, 2026". */
					__(
						'Your plan will change from %1$s to %2$s at your next renewal on %3$s. Until then you keep %1$s, and no refund or credit is issued.'
					),
					currentPlanName,
					targetPlanName,
					renewalDate
				)
			: sprintf(
					/* translators: %1$s is the current email plan name, %2$s the plan being switched to. */
					__(
						'Your plan will change from %1$s to %2$s at your next renewal. Until then you keep %1$s, and no refund or credit is issued.'
					),
					currentPlanName,
					targetPlanName
				);
	} )();

	// The delayed flow bills the new plan at renewal, so the server refuses it
	// without a payment method. The instant flow only refunds, so it does not.
	const isMissingPaymentMethod = ! isInstant && ! isRechargeable;

	const paymentMethodNotice =
		isMissingPaymentMethod && purchaseId
			? createInterpolateElement(
					__(
						'Your new plan is charged at your next renewal, so a payment method is required. <link>Add a payment method</link> to schedule this change.'
					),
					{
						link: (
							<RouterLink
								to={ billingPurchasePaymentMethodChangeRoute.fullPath }
								params={ { purchaseId } }
							/>
						),
					}
				)
			: null;

	const confirmLabel =
		isInstant && refundText
			? sprintf(
					/* translators: %s is a refunded amount, e.g. "$18". */
					__( 'Change plan and refund %s' ),
					refundText
				)
			: __( 'Change plan' );

	return (
		<ConfirmModal
			isOpen
			__experimentalHideHeader={ false }
			title={ isInstant ? __( 'Change your plan' ) : __( 'Schedule your plan change' ) }
			cancelButtonText={ __( 'Keep current plan' ) }
			confirmButtonProps={ {
				label: confirmLabel,
				isBusy,
				disabled: isBusy || isMissingPaymentMethod,
			} }
			onCancel={ onCancel }
			onConfirm={ onConfirm }
		>
			{ description }
			{ paymentMethodNotice && <> { paymentMethodNotice }</> }
		</ConfirmModal>
	);
}
