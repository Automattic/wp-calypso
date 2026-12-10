import { __experimentalVStack as VStack } from '@wordpress/components';
import { useAuth } from '../../../../app/auth';
import { ActionList } from '../../../../components/action-list';
import {
	AddMailboxesActionItem,
	ManageEmailPlanActionItem,
	isEmailPlanAtHighestTier,
	isEmailPlanManagementEnabled,
} from '../../../../emails/email-plans/components/email-plan';
import {
	isCentennialPurchase,
	isExpiredOrRemoved,
	isJetpackCrmProduct,
	isManageableByUser,
	isMarketplaceHoldingSitePurchase,
	isMarketplacePlugin,
} from '../../../../utils/purchase';
import { MovePurchaseActionItem } from '../../../move-purchase/components/move-purchase-action-item';
import { CancelOrRemoveActionButton } from '../../../purchase-cancellation/components/cancel-or-remove-action-button';
import { JetpackCRMDownloadsButton } from '../jetpack-crm-downloads-button';
import { ProductChangeActionItem } from '../product-change-action-item';
import { ReinstallButton } from '../reinstall-button';
import { RenewActionButton } from '../renew-action-button';
import { StorageUpgradeActionButton } from '../storage-upgrade-action-button';
import type { Purchase } from '@automattic/api-core';

export function PurchaseSettingsActions( { purchase }: { purchase: Purchase } ) {
	const { user } = useAuth();
	const isOwner = String( user.ID ) === String( purchase.user_id );
	const hasProductAction =
		( isMarketplacePlugin( purchase ) && ! isMarketplaceHoldingSitePurchase( purchase ) ) ||
		isJetpackCrmProduct( purchase.product_slug );

	// 100-year plans and domains have no self-serve actions (no upgrade, no
	// renew, no cancel/remove). Skip the card entirely so we don't render an
	// empty shell.
	if ( isCentennialPurchase( purchase ) ) {
		return null;
	}

	// Same for host-managed plans: upgrade and renew are false server-side and
	// cancel/remove are gated above, so every action in the list resolves to
	// nothing. Product links like CRM downloads still work, so the card stays
	// when there is one of those to show.
	if ( purchase.is_host_managed && ! hasProductAction ) {
		return null;
	}

	// Users who don't own the purchase are only supposed to get a limited set
	// of management links; if they aren't available, skip the card entirely so
	// we don't render an empty shell.
	if ( ! isOwner && ! hasProductAction ) {
		return null;
	}

	// Skip the card for a purchase only support can change: cancel and remove are
	// hidden above, and prepaid credits have nothing to renew or upgrade.
	if ( ! isManageableByUser( purchase ) && ! hasProductAction ) {
		return null;
	}

	return (
		<VStack spacing={ 4 }>
			<ActionList>
				<ReinstallButton purchase={ purchase } />
				<JetpackCRMDownloadsButton purchase={ purchase } />
				<ProductChangeActionItem purchase={ purchase } />
				{ ! isExpiredOrRemoved( purchase ) && isEmailPlanAtHighestTier( purchase ) && (
					<ManageEmailPlanActionItem purchase={ purchase } />
				) }
				<StorageUpgradeActionButton purchase={ purchase } />
				{ ! isExpiredOrRemoved( purchase ) && isEmailPlanManagementEnabled( purchase ) && (
					<AddMailboxesActionItem purchase={ purchase } />
				) }
				<RenewActionButton purchase={ purchase } />
				<MovePurchaseActionItem purchase={ purchase } />
				<CancelOrRemoveActionButton purchase={ purchase } />
			</ActionList>
		</VStack>
	);
}
