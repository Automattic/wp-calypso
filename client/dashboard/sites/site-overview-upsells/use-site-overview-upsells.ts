import { useExperiment } from 'calypso/lib/explat';
import {
	SITE_OVERVIEW_UPSELLS_EXPERIMENT,
	isEligibleForSiteOverviewUpsells,
	normalizeSiteOverviewUpsellsVariation,
} from '../../utils/site-overview-upsells';
import type { SiteOverviewUpsellsVariation } from '../../utils/site-overview-upsells';
import type { Site } from '@automattic/api-core';

export interface SiteOverviewUpsells {
	/**
	 * True while an eligible site's assignment loads. The overview shows no cards until then, so
	 * that nobody sees control's cards before their own.
	 */
	isLoading: boolean;
	variation: SiteOverviewUpsellsVariation;
}

export function useSiteOverviewUpsells( site: Site ): SiteOverviewUpsells {
	const isEligible = isEligibleForSiteOverviewUpsells( site );
	const [ isLoading, assignment ] = useExperiment( SITE_OVERVIEW_UPSELLS_EXPERIMENT, {
		isEligible,
	} );

	if ( ! isEligible ) {
		return { isLoading: false, variation: 'control' };
	}

	return {
		isLoading,
		variation: normalizeSiteOverviewUpsellsVariation( assignment?.variationName ),
	};
}
