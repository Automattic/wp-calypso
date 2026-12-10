import { useExperiment } from 'calypso/lib/explat';
import {
	SITE_OVERVIEW_UPSELLS_EXPERIMENTS,
	isEligibleForSiteOverviewUpsells,
	normalizeSiteOverviewUpsellsVariation,
} from '../../utils/site-overview-upsells';
import { hasSiteOverviewUpsellTimedOut } from './load-site-overview-upsells';
import type {
	SiteOverviewUpsellsExperiment,
	SiteOverviewUpsellsVariation,
} from '../../utils/site-overview-upsells';
import type { Site } from '@automattic/api-core';

interface SiteOverviewUpsell< E extends SiteOverviewUpsellsExperiment > {
	/**
	 * True while an eligible site's assignment loads. What the experiment changes stays hidden
	 * until then, so that nobody sees control before their own variation.
	 */
	isLoading: boolean;
	variation: SiteOverviewUpsellsVariation< E >;
}

function useSiteOverviewUpsell< E extends SiteOverviewUpsellsExperiment >(
	experiment: E,
	isEligible: boolean
): SiteOverviewUpsell< E > {
	const [ isLoading, assignment ] = useExperiment(
		SITE_OVERVIEW_UPSELLS_EXPERIMENTS[ experiment ].name,
		{ isEligible }
	);

	if ( ! isEligible || hasSiteOverviewUpsellTimedOut( experiment ) ) {
		return { isLoading: false, variation: 'control' };
	}

	return {
		isLoading,
		variation: normalizeSiteOverviewUpsellsVariation( experiment, assignment?.variationName ),
	};
}

export function useSiteOverviewUpsells( site: Site ) {
	const isEligible = isEligibleForSiteOverviewUpsells( site );

	return {
		planOffer: useSiteOverviewUpsell( 'planOffer', isEligible ),
		upgradeButton: useSiteOverviewUpsell( 'upgradeButton', isEligible ),
	};
}
