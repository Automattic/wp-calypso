import { DotcomPlans } from '@automattic/api-core';
import { isSelfHostedJetpackConnected } from './site-types';
import type { Site } from '@automattic/api-core';

export const SITE_OVERVIEW_UPSELLS_EXPERIMENT = 'calypso_site_overview_free_upsells_202701_v1';

export const SITE_OVERVIEW_UPSELLS_VARIATIONS = [
	'control',
	'domain_card',
	'plan_card',
	'upgrade_button',
] as const;

export type SiteOverviewUpsellsVariation = ( typeof SITE_OVERVIEW_UPSELLS_VARIATIONS )[ number ];

/**
 * Map an ExPlat variation name onto a known variation. Anything unrecognized, including no
 * assignment, is `control`, so a missing or misconfigured experiment shows today's overview.
 */
export function normalizeSiteOverviewUpsellsVariation(
	variationName: string | null | undefined
): SiteOverviewUpsellsVariation {
	return SITE_OVERVIEW_UPSELLS_VARIATIONS.find( ( name ) => name === variationName ) ?? 'control';
}

/**
 * Only sites on the WordPress.com Free plan take part. A free site on Atomic is a preview a funnel
 * built before its owner paid, and its Plan card already asks the owner to buy it.
 */
export function isEligibleForSiteOverviewUpsells( site: Site ): boolean {
	return (
		site.plan?.product_slug === DotcomPlans.FREE_PLAN &&
		! site.is_wpcom_atomic &&
		! site.is_wpcom_staging_site &&
		! site.is_a4a_dev_site &&
		! isSelfHostedJetpackConnected( site )
	);
}
