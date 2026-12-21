import { Button } from '@wordpress/components';
import { __, _x } from '@wordpress/i18n';
import { useAnalytics } from '../../../../app/analytics';
import { useAuth } from '../../../../app/auth';
import { ActionList } from '../../../../components/action-list';
import { getRenewalUrlFromPurchase } from '../../../../utils/purchase';
import type { Purchase } from '@automattic/api-core';

function renewPurchase( purchase: Purchase ): void {
	window.location.href = getRenewalUrlFromPurchase( purchase );
}

export function RenewActionButton( { purchase }: { purchase: Purchase } ) {
	const { user } = useAuth();
	// The purchase list gates its renewal link on these same two conditions.
	const canBeRenewed =
		purchase.can_explicit_renew && String( user.ID ) === String( purchase.user_id );
	const { recordTracksEvent } = useAnalytics();
	if ( ! canBeRenewed ) {
		return null;
	}

	return (
		<ActionList.ActionItem
			title={ __( 'Renew now' ) }
			description={ __( 'Renew your subscription manually.' ) }
			actions={
				<Button
					variant="secondary"
					size="compact"
					onClick={ () => {
						recordTracksEvent( 'calypso_purchases_renew_now_click', {
							product_slug: purchase.product_slug,
							position: 'purchase-settings',
						} );
						renewPurchase( purchase );
					} }
				>
					{ _x(
						'Renew',
						'Immediately pay for and receive another term of the subscription, extending the expiration date by another term.'
					) }
				</Button>
			}
		/>
	);
}
