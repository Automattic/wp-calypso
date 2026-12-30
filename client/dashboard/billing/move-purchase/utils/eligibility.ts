import { isEnabled } from '@automattic/calypso-config';
import {
	hasQueryableSite,
	isCentennialPurchase,
	isDotcomPlan,
	isExpiredOrRemoved,
	isManageableByUser,
} from '../../../utils/purchase';
import type { Purchase, Site } from '@automattic/api-core';

export function useIsPurchaseSiteTransferEnabled(): boolean {
	return isEnabled( 'purchases/site-transfer' );
}

/**
 * Whether the purchase is a kind its owner can move to another of their sites:
 * an active WordPress.com plan or domain on a real site.
 *
 * The site transfer endpoints have the final say. This only rules out purchases
 * that could never move, so the action isn't offered for them.
 */
export function isPurchaseMovableToAnotherSite( purchase: Purchase ): boolean {
	if ( ! isDotcomPlan( purchase ) && ! purchase.is_domain ) {
		return false;
	}

	if ( isExpiredOrRemoved( purchase ) || ! hasQueryableSite( purchase ) ) {
		return false;
	}

	if ( purchase.is_host_managed || ! isManageableByUser( purchase ) ) {
		return false;
	}

	return ! isCentennialPurchase( purchase ) && ! purchase.is_trial_plan;
}

/**
 * Whether to list a site as one the purchase might move to. This leaves out
 * the sites the targets endpoint would leave out too, as far as the site's
 * details tell. The endpoint explains why each listed site can or can't
 * receive the purchase.
 */
export function isSiteListedAsTarget( purchase: Purchase, site: Site ): boolean {
	if ( site.ID === purchase.blog_id ) {
		return false;
	}

	if (
		site.is_wpcom_staging_site ||
		site.is_vip ||
		site.is_a4a_dev_site ||
		site.options?.is_wpforteams_site
	) {
		return false;
	}

	// Self-hosted Jetpack sites. Atomic sites report `jetpack` too.
	return ! ( site.jetpack && ! site.is_wpcom_atomic );
}
