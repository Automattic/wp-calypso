import { useNavigate } from '@tanstack/react-router';
import { Button } from '@wordpress/components';
import { _x } from '@wordpress/i18n';
import { useAuth } from '../../../../app/auth';
import { useLocale } from '../../../../app/locale';
import { billingPurchaseCancelRoute } from '../../../../app-dotcom/routes/me/billing/purchases/purchase/cancel/route';
import { ActionList } from '../../../../components/action-list';
import { formatDate } from '../../../../utils/datetime';
import {
	hasAmountAvailableToRefund,
	isDomainMapping,
	isDomainTransfer,
	isExpiredAndInGracePeriod,
	isIncludedWithPlan,
	isManageableByUser,
	isRemoved,
} from '../../../../utils/purchase';
import { classifyPurchaseForCopy } from '../../utils/classify-purchase-for-copy';
import { getCancelButtonCopy, getRemoveButtonCopy } from './get-cancel-remove-copy';
import type { Purchase } from '@automattic/api-core';

export function CancelOrRemoveActionButton( { purchase }: { purchase: Purchase } ) {
	const { user } = useAuth();
	const navigate = useNavigate();
	const locale = useLocale();

	if ( String( user.ID ) !== String( purchase.user_id ) ) {
		return null;
	}

	// A fully removed subscription (no longer active) has nothing left to
	// cancel or remove.
	if ( isRemoved( purchase ) ) {
		return null;
	}

	// The host owns the billing relationship for these, so cancelling has to
	// happen there. `is_cancelable` and `is_removable` are both false server-side
	// for them, but visibility below is driven by auto-renew state rather than by
	// those flags, so the check has to be repeated here. Agency-provisioned
	// purchases are bought through WordPress.com and stay cancellable.
	if ( purchase.is_host_managed ) {
		return null;
	}

	// Only support can cancel or remove some purchases.
	if ( ! isManageableByUser( purchase ) ) {
		return null;
	}

	// WordAds and non-primary domain warnings are shown inline on the confirmation screen
	// under purchases/split-cancel-remove (see cancellation-main-content.tsx).
	// FIXME: render "Domain transfers can take anywhere from five to seven days to complete." next to cancel button (see domainTransferDuration)

	const goToCancel = ( intent?: 'cancel' | 'remove' ) =>
		navigate( {
			to: billingPurchaseCancelRoute.fullPath,
			params: { purchaseId: purchase.ID },
			...( intent ? { search: { intent } } : {} ),
		} );

	const hasRefund = hasAmountAvailableToRefund( purchase );
	const autoRenewOn = purchase.is_auto_renew_enabled;
	// A purchase bundled with a plan renews with that plan, so cancelling its
	// auto-renew is meaningless — removal is the only action that does anything.
	// Only domain connections can be removed on their own; the rest of a plan's
	// bundle has to go with the plan.
	const isBundledWithPlan = isIncludedWithPlan( purchase );
	// Domain transfer gate: non-refundable transfers can't be cancelled without
	// support intervention (preserves legacy behavior on classic; adds it to
	// dashboard). Remove button is unaffected — a completed transfer with
	// auto-renew off can still be removed below.
	const isTransferNonRefundable = isDomainTransfer( purchase ) && ! hasRefund;
	// Visibility is driven mainly by what the user controls:
	// - Cancel: auto-renew is on (stopping it halts any upcoming retry too).
	// - Remove: auto-renew is already off (cancelled subscriptions awaiting
	//   removal, etc.).
	// During the post-expiration grace period, we force the "Remove"
	// option, though; given how close the subscription is to being removed
	// anyway, turning off auto-renew via a "cancel" option would be
	// confusing. (If the subscription still has grace period renewal
	// attempts scheduled, the user can still disable auto-renew via the
	// dedicated toggle instead.)
	// When a refund is available with auto-renew still on, the refund path is
	// surfaced inside the cancel flow via RefundEligibilityNotice instead of
	// a second CTA here.
	// Verified against wpcom-billing backend — cancel / disable-auto-renew /
	// delete endpoints all accept the call in pending-renewal state, so we
	// don't need to special-case it.
	const showCancel =
		! isBundledWithPlan &&
		autoRenewOn &&
		! isTransferNonRefundable &&
		! isExpiredAndInGracePeriod( purchase );
	const showRemove = isBundledWithPlan
		? isDomainMapping( purchase )
		: ! autoRenewOn || isExpiredAndInGracePeriod( purchase );

	if ( ! showCancel && ! showRemove ) {
		return null;
	}

	// Use non-breaking spaces in the date so it doesn't wrap mid-date
	// (e.g. "April\n16, 2027") in narrow viewports.
	const expiryDateFormatted = purchase.expiry_date
		? formatDate( new Date( purchase.expiry_date ), locale, {
				dateStyle: 'long',
			} ).replace( / /g, '\u00A0' )
		: '';

	const category = classifyPurchaseForCopy( purchase );
	const cancelCopy = showCancel
		? getCancelButtonCopy( {
				category,
				productName: purchase.product_name,
				expiryDateFormatted,
			} )
		: null;
	const removeCopy = showRemove
		? getRemoveButtonCopy( { category, productName: purchase.product_name, hasRefund } )
		: null;

	return (
		<>
			{ cancelCopy && (
				<ActionList.ActionItem
					title={ cancelCopy.label }
					description={ cancelCopy.description }
					actions={
						<Button
							variant="secondary"
							// When Remove is shown alongside Cancel, keep Cancel neutral so
							// the destructive emphasis goes to Remove only. When Cancel is
							// the lone destructive action, make it red.
							isDestructive={ ! showRemove }
							size="compact"
							onClick={ () => goToCancel( 'cancel' ) }
						>
							{ _x( 'Cancel', 'Stop the subscription from automatically charging and renewing' ) }
						</Button>
					}
				/>
			) }
			{ removeCopy && (
				<ActionList.ActionItem
					title={ removeCopy.label }
					description={ removeCopy.description }
					actions={
						<Button
							variant="secondary"
							isDestructive
							size="compact"
							onClick={ () => goToCancel( 'remove' ) }
						>
							{ _x(
								'Remove',
								'Remove the cancelled or expired subscription from the list of active purchases.'
							) }
						</Button>
					}
				/>
			) }
		</>
	);
}
