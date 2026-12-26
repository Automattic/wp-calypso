import { useQuery } from '@tanstack/react-query';
import { useEffect } from 'react';
import { useAnalytics } from '../../../app/analytics';
import {
	SITE_OVERVIEW_UPSELLS_EXPERIMENTS,
	isEligibleForSiteOverviewUpsells,
} from '../utils/experiments';
import { siteOverviewUpsellQuery } from '../utils/site-overview-upsell-query';
import type {
	SiteOverviewUpsellsExperiment,
	SiteOverviewUpsellsVariation,
} from '../utils/experiments';
import type { Site } from '@automattic/api-core';

export interface SiteOverviewUpsell< E extends SiteOverviewUpsellsExperiment > {
	/**
	 * True while an eligible site's assignment loads, for two seconds at most. The route loader
	 * settles it before the page renders, so this happens only after a hover preload, which skips it.
	 */
	isLoading: boolean;
	variation: SiteOverviewUpsellsVariation< E >;
}

function useSiteOverviewUpsell< E extends SiteOverviewUpsellsExperiment >(
	experiment: E,
	isEligible: boolean
): SiteOverviewUpsell< E > {
	const { name } = SITE_OVERVIEW_UPSELLS_EXPERIMENTS[ experiment ];
	const { recordTracksEvent } = useAnalytics();
	const { data, isLoading } = useQuery( {
		...siteOverviewUpsellQuery( experiment ),
		enabled: isEligible,
	} );
	const isTimedOut = isEligible && !! data?.timedOut;

	// ExPlat still counts a timed-out user in their assigned group, so the analysis needs to know
	// they saw `control`.
	useEffect( () => {
		if ( isTimedOut ) {
			recordTracksEvent( 'calypso_dashboard_site_overview_upsell_assignment_timeout', {
				experiment_name: name,
			} );
		}
	}, [ isTimedOut, name, recordTracksEvent ] );

	return {
		// A disabled query still reports a request that a Free site started.
		isLoading: isEligible && isLoading,
		// Another site's answer is cached for the user, but this site may not take part.
		variation: ( isEligible && data?.variation ) || 'control',
	};
}

/**
 * The user's variation in each Free site overview experiment. Sites that can't take part are left
 * out of both and get `control`.
 */
export function useSiteOverviewUpsells( site: Site ) {
	const isEligible = isEligibleForSiteOverviewUpsells( site );

	return {
		planOffer: useSiteOverviewUpsell( 'planOffer', isEligible ),
		upgradeButton: useSiteOverviewUpsell( 'upgradeButton', isEligible ),
	};
}
