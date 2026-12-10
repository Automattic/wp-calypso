import { DotcomPlans } from '@automattic/api-core';
import { isSelfHostedJetpackConnected } from '../../../utils/site-types';
import type { Site } from '@automattic/api-core';

/**
 * Two 50/50 experiments on the same Free sites. ExPlat assigns each one on its own, so each change
 * is measured across every visitor.
 */
export const SITE_OVERVIEW_UPSELLS_EXPERIMENTS = {
	planOffer: {
		name: 'calypso_site_overview_free_plan_offer_202701_v1',
		treatment: 'plan_offer',
	},
	upgradeButton: {
		name: 'calypso_site_overview_free_upgrade_button_202701_v1',
		treatment: 'upgrade_button',
	},
} as const;

export type SiteOverviewUpsellsExperiment = keyof typeof SITE_OVERVIEW_UPSELLS_EXPERIMENTS;

export type SiteOverviewUpsellsVariation< E extends SiteOverviewUpsellsExperiment > =
	'control' | ( typeof SITE_OVERVIEW_UPSELLS_EXPERIMENTS )[ E ][ 'treatment' ];

/**
 * Map an ExPlat variation name onto the experiment's own. Anything unrecognized, including no
 * assignment, is `control`, so a missing or misconfigured experiment shows today's overview.
 */
export function normalizeSiteOverviewUpsellsVariation< E extends SiteOverviewUpsellsExperiment >(
	experiment: E,
	variationName: string | null | undefined
): SiteOverviewUpsellsVariation< E > {
	const { treatment } = SITE_OVERVIEW_UPSELLS_EXPERIMENTS[ experiment ];
	return variationName === treatment ? treatment : 'control';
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
