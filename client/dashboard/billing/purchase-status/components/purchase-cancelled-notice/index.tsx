import { __, sprintf } from '@wordpress/i18n';
import { useLocale } from '../../../../app/locale';
import Notice, { NoticeActionLinkButton } from '../../../../components/notice';
import { formatDate } from '../../../../utils/datetime';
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

	if ( intent === 'auto-renew' ) {
		const productNoun = getProductNounForCategory( classifyPurchaseForCopy( purchase ) );
		return (
			<Notice variant="success" onClose={ onClose }>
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
					<NoticeActionLinkButton
						variant="solid"
						href={ exportUrl }
						target="_blank"
						rel="noreferrer"
					>
						{ __( 'Download backup' ) }
					</NoticeActionLinkButton>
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
		<Notice variant="success" onClose={ onClose }>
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
