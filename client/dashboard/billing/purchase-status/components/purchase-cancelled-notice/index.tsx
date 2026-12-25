import { HostingFeatures } from '@automattic/api-core';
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
import { dashboardLink } from '../../../../utils/link';
import { isExpiredOrRemoved, isOneTimePurchase } from '../../../../utils/purchase';
import { hasHostingFeature } from '../../../../utils/site-features';
import { siteTypeSupportsFeature } from '../../../../utils/site-type-feature-support';
import {
	classifyPurchaseForCopy,
	getProductNounForCategory,
} from '../../../purchase-cancellation/utils/classify-purchase-for-copy';
import type { Purchase, Site } from '@automattic/api-core';

/**
 * Transient success notice shown on Purchase Settings after a cancel.
 * Gated by the caller (on the `?cancelled=true` search param). Dismissible via
 * the built-in close button on the Notice component.
 */
export function PurchaseCancelledNotice( {
	purchase,
	site,
	intent,
	onClose,
}: {
	purchase: Purchase;
	site?: Site;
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
						<ReactivateAction purchase={ purchase } intent={ intent } variant="solid" />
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
		const hasBackups =
			site &&
			siteTypeSupportsFeature( site, 'backups' ) &&
			hasHostingFeature( site, HostingFeatures.BACKUPS_SELF_SERVE );
		return (
			<Notice
				variant="success"
				onClose={ onClose }
				actions={
					<>
						{ canReactivate && (
							<ReactivateAction purchase={ purchase } intent={ intent } variant="solid" />
						) }
						<NoticeActionLinkButton
							variant={ canReactivate ? 'outline' : 'solid' }
							href={
								hasBackups
									? dashboardLink( `/sites/${ purchase.site_slug }/backups` )
									: `https://${ purchase.domain }/wp-admin/export.php`
							}
							target="_blank"
							rel="noreferrer"
						>
							{ hasBackups ? __( 'Download backup' ) : __( 'Export your content' ) }
						</NoticeActionLinkButton>
					</>
				}
			>
				{ hasBackups
					? sprintf(
							/* translators: %(expiryDate)s is a date like "April 21, 2027". */
							__(
								'Your subscription is cancelled and you won’t be billed again. Your site stays live until %(expiryDate)s. Download a backup to save your content, themes, and plugins.'
							),
							{ expiryDate }
						)
					: sprintf(
							/* translators: %(expiryDate)s is a date like "April 21, 2027". */
							__(
								'Your subscription is cancelled and you won’t be billed again. Your site stays live until %(expiryDate)s. Export your content before then.'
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
					<ReactivateAction purchase={ purchase } intent={ intent } variant="solid" />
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
}: {
	purchase: Purchase;
	intent?: 'auto-renew';
	variant: 'solid' | 'outline';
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
				setAutoRenew( { purchaseId: purchase.ID, autoRenew: true } );
			} }
		>
			{ __( 'Turn on auto-renew' ) }
		</NoticeActionButton>
	);
}
