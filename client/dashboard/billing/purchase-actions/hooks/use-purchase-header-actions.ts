import { useHasEnTranslation } from '@automattic/i18n-utils';
import { _x } from '@wordpress/i18n';
import { useAnalytics } from '../../../app/analytics';
import { useAuth } from '../../../app/auth';
import { getRenewalUrlFromPurchase, isExpiredOrRemoved } from '../../../utils/purchase';
import { getPlanChangeReturnUrls, getSitePurchaseStorageUpgradeUrl } from '../../../utils/site-url';
import {
	getNonPlanUpgradeAction,
	getPlanChangeAction,
	getUpgradeControlLabel,
	isStorageUpgradeShown,
} from '../utils';
import { useIsOnSale } from './use-is-on-sale';
import type { Purchase } from '@automattic/api-core';

/**
 * Label and destination for the header CTA and quick-actions menu, which promote
 * upgrades only — offering downgrades is the body action's job.
 */
function getHeaderUpgradeAction(
	purchase: Purchase,
	isOnSale?: ( productSlug: string ) => boolean
): { href: string; title: string } | undefined {
	// WordPress.com plans go through the shared helper. A plan that gets nothing
	// back has no upgrade to offer, and the non-plan path rejects it too.
	const planAction = getPlanChangeAction( purchase, {
		...getPlanChangeReturnUrls( purchase ),
		upgradeOnly: true,
	} );
	if ( planAction ) {
		return { href: planAction.href, title: planAction.title };
	}

	return getNonPlanUpgradeAction( purchase, isOnSale );
}

export interface PurchaseHeaderAction {
	label: string;
	href: string;
	recordClick: () => void;
}

/**
 * The quick actions offered in the page header, most prominent first. Empty for
 * anyone but the purchase's owner.
 */
export function usePurchaseHeaderActions( purchase: Purchase ): PurchaseHeaderAction[] {
	const hasEnTranslation = useHasEnTranslation();
	const { user } = useAuth();
	const { recordTracksEvent } = useAnalytics();
	const isOnSale = useIsOnSale( purchase );

	// The purchase list gates its renewal link on ownership too.
	if ( String( user.ID ) !== String( purchase.user_id ) ) {
		return [];
	}

	const actions: PurchaseHeaderAction[] = [];
	const upgradeAction = getHeaderUpgradeAction( purchase, isOnSale );
	const storageUpgradeUrl = getSitePurchaseStorageUpgradeUrl( purchase );

	if ( upgradeAction ) {
		actions.push( {
			label: getUpgradeControlLabel( purchase, upgradeAction.title, hasEnTranslation ),
			href: upgradeAction.href,
			recordClick: () =>
				recordTracksEvent( 'calypso_purchases_upgrade_plan', {
					status: isExpiredOrRemoved( purchase ) ? 'expired' : 'active',
					plan: purchase.product_name,
				} ),
		} );
	}

	if ( isStorageUpgradeShown( purchase ) && storageUpgradeUrl ) {
		actions.push( {
			label: _x( 'Upgrade storage', 'Buy more storage space for the subscription.' ),
			href: storageUpgradeUrl,
			recordClick: () =>
				recordTracksEvent( 'calypso_purchases_upgrade_storage', {
					status: isExpiredOrRemoved( purchase ) ? 'expired' : 'active',
					plan: purchase.product_name,
				} ),
		} );
	}

	if ( purchase.can_explicit_renew ) {
		actions.push( {
			label: _x(
				'Renew',
				'Immediately pay for and receive another term of the subscription, extending the expiration date by another term.'
			),
			href: getRenewalUrlFromPurchase( purchase ),
			recordClick: () =>
				recordTracksEvent( 'calypso_purchases_renew_now_click', {
					product_slug: purchase.product_slug,
					position: 'purchase-settings',
				} ),
		} );
	}

	return actions;
}
