import { userPurchaseSetAutoRenewQuery } from '@automattic/api-queries';
import { useMutation } from '@tanstack/react-query';
import { __, sprintf } from '@wordpress/i18n';
import { useAnalytics } from '../../../../app/analytics';
import { useLocale } from '../../../../app/locale';
import { withSnackbar } from '../../../../app/snackbars/with-snackbar';
import { billingPurchasePaymentMethodChangeRoute } from '../../../../app-dotcom/routes/me/billing/purchases/purchase/payment-method/change/route';
import Notice, {
	NoticeActionButton,
	NoticeActionLinkButton,
	RouterNoticeActionLinkButton,
} from '../../../../components/notice';
import { formatDate } from '../../../../utils/datetime';
import { isExpiredOrRemoved, isOneTimePurchase } from '../../../../utils/purchase';
import {
	classifyPurchaseForCopy,
	getProductNounForCategory,
} from '../../../purchase-cancellation/utils/classify-purchase-for-copy';
import type { Purchase } from '@automattic/api-core';

/**
 * Transient success notice shown on Purchase Settings after a cancel.
 * Gated by the caller (on the `?cancelled=true` search param). Dismissible via
 * the built-in close button on the Notice component.
 */
export function PurchaseCancelledNotice( {
	purchase,
	intent,
	onClose,
}: {
	purchase: Purchase;
	intent?: 'auto-renew';
	onClose: () => void;
} ) {
	const locale = useLocale();

	// One-time purchases and edge cases without an expiry can't render a
	// meaningful "until <date>" message, so skip the notice entirely.
	if ( ! purchase.expiry_date ) {
		return null;
	}
	const expiryDate = formatDate( new Date( purchase.expiry_date ), locale, { dateStyle: 'long' } );
	const canReactivate = canTurnAutoRenewBackOn( purchase );

	if ( intent === 'auto-renew' ) {
		const productNoun = getProductNounForCategory( classifyPurchaseForCopy( purchase ) );
		return (
			<Notice
				variant="success"
				onClose={ onClose }
				actions={
					canReactivate ? (
						<ReactivateAction
							purchase={ purchase }
							intent={ intent }
							variant="solid"
							onReactivated={ onClose }
						/>
					) : undefined
				}
			>
				{ sprintf(
					/* translators: %(productNoun)s is plan/domain/email/theme/plugin/subscription, %(expiryDate)s is a date like "April 21, 2027" */
					__(
						'Auto-renew has been disabled. You won’t be billed again, and you’ll continue to have access to the %(productNoun)s until %(expiryDate)s.'
					),
					{ productNoun, expiryDate }
				) }
			</Notice>
		);
	}

	if ( purchase.will_atomic_revert_after_removal ) {
		const exportUrl = `https://${ purchase.domain }/wp-admin/export.php`;
		return (
			<Notice
				variant="success"
				onClose={ onClose }
				actions={
					<>
						<NoticeActionLinkButton
							variant="solid"
							href={ exportUrl }
							target="_blank"
							rel="noreferrer"
						>
							{ __( 'Download backup' ) }
						</NoticeActionLinkButton>
						{ canReactivate && (
							<ReactivateAction
								purchase={ purchase }
								intent={ intent }
								variant="outline"
								onReactivated={ onClose }
							/>
						) }
					</>
				}
			>
				{ sprintf(
					/* translators: %(expiryDate)s is a date like "April 21, 2027". */
					__(
						'Your subscription is cancelled and you won’t be billed again. Your site stays live until %(expiryDate)s. Download a backup to save your content, themes, and plugins.'
					),
					{ expiryDate }
				) }
			</Notice>
		);
	}

	const productNoun = getProductNounForCategory( classifyPurchaseForCopy( purchase ) );
	return (
		<Notice
			variant="success"
			onClose={ onClose }
			actions={
				canReactivate ? (
					<ReactivateAction
						purchase={ purchase }
						intent={ intent }
						variant="solid"
						onReactivated={ onClose }
					/>
				) : undefined
			}
		>
			{ sprintf(
				/* translators: %(productNoun)s is plan/domain/email/theme/plugin/subscription, %(expiryDate)s is a date like "April 21, 2027" */
				__(
					'Your subscription is cancelled and you won’t be billed again. You’ll continue to have access to the %(productNoun)s until %(expiryDate)s.'
				),
				{ productNoun, expiryDate }
			) }
		</Notice>
	);
}

function canTurnAutoRenewBackOn( purchase: Purchase ): boolean {
	return (
		! purchase.is_auto_renew_enabled &&
		! isExpiredOrRemoved( purchase ) &&
		! isOneTimePurchase( purchase )
	);
}

/**
 * Undoes the cancel from the notice itself, so the customer doesn't have to
 * dismiss it to reach the "Turn on auto-renew" action it covers up.
 *
 * Turning auto-renew on does nothing without a chargeable payment method, so
 * a purchase without one goes to add a payment method instead, which turns
 * auto-renew on by itself.
 */
function ReactivateAction( {
	purchase,
	intent,
	variant,
	onReactivated,
}: {
	purchase: Purchase;
	intent?: 'auto-renew';
	variant: 'solid' | 'outline';
	onReactivated: () => void;
} ) {
	const { recordTracksEvent } = useAnalytics();
	const { mutate: setAutoRenew, isPending } = useMutation(
		withSnackbar( userPurchaseSetAutoRenewQuery(), {
			success: __( 'Auto-renew has been enabled.' ),
		} )
	);
	const recordClick = () =>
		recordTracksEvent( 'calypso_purchases_cancelled_notice_reactivate_click', {
			purchase_id: purchase.ID,
			intent: intent ?? 'cancel',
			is_rechargeable: Boolean( purchase.is_rechargeable ),
		} );

	if ( ! purchase.is_rechargeable ) {
		return (
			<RouterNoticeActionLinkButton
				variant={ variant }
				to={ billingPurchasePaymentMethodChangeRoute.fullPath }
				params={ { purchaseId: purchase.ID } }
				onClick={ recordClick }
			>
				{ __( 'Turn on auto-renew' ) }
			</RouterNoticeActionLinkButton>
		);
	}

	return (
		<NoticeActionButton
			variant={ variant }
			disabled={ isPending }
			loading={ isPending }
			onClick={ () => {
				recordClick();
				setAutoRenew( { purchaseId: purchase.ID, autoRenew: true }, { onSuccess: onReactivated } );
			} }
		>
			{ __( 'Turn on auto-renew' ) }
		</NoticeActionButton>
	);
}
