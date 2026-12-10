import { Button } from '@wordpress/components';
import { __, _x } from '@wordpress/i18n';
import { useAnalytics } from '../../../../app/analytics';
import { useAuth } from '../../../../app/auth';
import { ActionList } from '../../../../components/action-list';
import { isExpiredOrRemoved } from '../../../../utils/purchase';
import { getSitePurchaseStorageUpgradeUrl } from '../../../../utils/site-url';
import { isStorageUpgradeShown, upgradePurchase } from '../../utils';
import type { Purchase } from '@automattic/api-core';

export function StorageUpgradeActionButton( { purchase }: { purchase: Purchase } ) {
	const { user } = useAuth();
	const { recordTracksEvent } = useAnalytics();
	if ( String( user.ID ) !== String( purchase.user_id ) ) {
		return null;
	}
	if ( ! isStorageUpgradeShown( purchase ) ) {
		return null;
	}
	const storageUpgradeUrl = getSitePurchaseStorageUpgradeUrl( purchase );
	if ( ! storageUpgradeUrl ) {
		return null;
	}
	return (
		<ActionList.ActionItem
			title={ __( 'Upgrade storage' ) }
			description={ __( 'Get more storage space.' ) }
			actions={
				<Button
					variant="secondary"
					size="compact"
					onClick={ () => {
						recordTracksEvent( 'calypso_purchases_upgrade_storage', {
							status: isExpiredOrRemoved( purchase ) ? 'expired' : 'active',
							plan: purchase.product_name,
						} );
						upgradePurchase( storageUpgradeUrl );
					} }
				>
					{ _x( 'Upgrade storage', 'Buy more storage space for the subscription.' ) }
				</Button>
			}
		/>
	);
}
