import config from '@automattic/calypso-config';
import { __, _x } from '@wordpress/i18n';
import { isEmailPlanAtHighestTier } from '../../emails/email-plans/components/email-plan';
import { isExpiredOrRemoved, isStorageUpgradeEligible, isTitanMail } from '../../utils/purchase';
import {
	getSitePurchaseUpgradeUrl,
	getUpgradedPurchaseRedirectUrl,
	getWpcomPlanChangeTarget,
} from '../../utils/site-url';
import type { WpcomPlanChangeInput, WpcomPlanChangeTarget } from '../../utils/site-url';
import type { Purchase } from '@automattic/api-core';

export function upgradePurchase( upgradeUrl: string ): void {
	window.location.href = upgradeUrl;
}

/** Where to send anything that isn't a WordPress.com plan to upgrade. */
export function getNonPlanUpgradeAction(
	purchase: Purchase,
	isOnSale?: ( productSlug: string ) => boolean
): { href: string; title: string } | undefined {
	if ( ! purchase.is_upgradable ) {
		return undefined;
	}
	// Titan email upgrades route through the flag-gated tier grid; without the flag
	// the upgrade URL would fall through to the wrong (site plan) page.
	if ( isTitanMail( purchase ) && ! config.isEnabled( 'emails/titan-tiers' ) ) {
		return undefined;
	}
	// The highest email tier has nothing to upgrade to; "Manage your plan"
	// takes over so the user can still reach the plan grid.
	if ( isEmailPlanAtHighestTier( purchase ) ) {
		return undefined;
	}
	const href = getSitePurchaseUpgradeUrl(
		purchase,
		getUpgradedPurchaseRedirectUrl( purchase ),
		isOnSale
	);
	return href
		? {
				href,
				// Jetpack plans are plans too, even though they route through here
				// rather than the WordPress.com plan-change helper.
				title: purchase.is_plan ? __( 'Upgrade plan' ) : __( 'Upgrade subscription' ),
			}
		: undefined;
}

/**
 * Whether the storage upgrade action is offered.
 *
 * Partner-managed subscriptions are excluded for the same reason `is_upgradable`
 * is false for them server-side: the partner does the buying. There is no
 * server-side flag for the storage add-on specifically, so it is checked here.
 */
export function isStorageUpgradeShown( purchase: Purchase ): boolean {
	return (
		isStorageUpgradeEligible( purchase ) &&
		! isExpiredOrRemoved( purchase ) &&
		! purchase.is_partner_managed
	);
}

/**
 * The label for the control that starts an upgrade — the body button, the header
 * CTA and the quick-actions menu item.
 *
 * Usually just "Upgrade", since the surrounding title already says what is being
 * upgraded. The exception is when the storage upgrade action is alongside it, in
 * which case the label has to name what it upgrades so the two can be told apart.
 */
export function getUpgradeControlLabel(
	purchase: Purchase,
	distinguishingLabel: string,
	hasEnTranslation: ( single: string, context?: string ) => boolean
): string {
	if ( isStorageUpgradeShown( purchase ) ) {
		return distinguishingLabel;
	}
	// "Upgrade" under this context is new to this codebase, so it is not
	// translated here yet. Until it syncs, fall back to the longer label, which
	// is translated everywhere.
	return hasEnTranslation( 'Upgrade', 'Call to action to buy a new plan' )
		? _x( 'Upgrade', 'Call to action to buy a new plan' )
		: distinguishingLabel;
}

export interface PlanChangeAction extends WpcomPlanChangeTarget {
	title: string;
	description: string;
}

export type PlanChangeActionInput = WpcomPlanChangeInput;

/**
 * The single "pick a different plan" action for a WordPress.com plan, shared by
 * the dashboard and legacy manage-purchase screens so the label and the
 * destination can't disagree. Returns `null` when there is no such action to
 * offer.
 *
 * Callers are responsible for checking that the user has permission to perform
 * the action.
 */
export function getPlanChangeAction(
	purchase: Purchase,
	input: PlanChangeActionInput
): PlanChangeAction | null {
	const target = getWpcomPlanChangeTarget( purchase, input );
	if ( ! target ) {
		return null;
	}

	return target.offersDowngrades
		? {
				...target,
				title: __( 'Change plan' ),
				description: __( 'Upgrade or downgrade to a plan that works for you.' ),
			}
		: {
				...target,
				title: __( 'Upgrade plan' ),
				description: __( 'Find the best fit for your needs.' ),
			};
}
