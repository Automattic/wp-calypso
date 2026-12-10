import { useEffect, useSyncExternalStore } from 'react';
import { useExperiment } from 'calypso/lib/explat';
import { useAnalytics } from '../../../app/analytics';
import {
	SITE_OVERVIEW_UPSELLS_EXPERIMENTS,
	isEligibleForSiteOverviewUpsells,
	normalizeSiteOverviewUpsellsVariation,
} from '../utils/experiments';
import {
	claimSiteOverviewUpsellTimeoutReport,
	decideSiteOverviewUpsell,
	getSiteOverviewUpsellDecision,
	settleSiteOverviewUpsell,
	subscribeToSiteOverviewUpsellDecisions,
} from '../utils/load-assignments';
import type {
	SiteOverviewUpsellsExperiment,
	SiteOverviewUpsellsVariation,
} from '../utils/experiments';
import type { Site } from '@automattic/api-core';

interface SiteOverviewUpsell< E extends SiteOverviewUpsellsExperiment > {
	/**
	 * True while an eligible site's assignment loads, for two seconds at most. What the experiment
	 * changes stays hidden until then, so that nobody sees control before their own variation.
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
	const [ isLoading, assignment ] = useExperiment( name, { isEligible } );
	const decision = useSyncExternalStore( subscribeToSiteOverviewUpsellDecisions, () =>
		getSiteOverviewUpsellDecision( experiment )
	);
	const loadedVariation = normalizeSiteOverviewUpsellsVariation(
		experiment,
		assignment?.variationName
	);

	// Keep a variation once it's shown, and cap the wait when the route loader didn't settle it,
	// such as when a hover preload skipped it.
	useEffect( () => {
		if ( ! isEligible || decision ) {
			return;
		}
		if ( ! isLoading ) {
			decideSiteOverviewUpsell( experiment, { variation: loadedVariation, timedOut: false } );
			return;
		}
		settleSiteOverviewUpsell( experiment );
	}, [ experiment, isEligible, isLoading, decision, loadedVariation ] );

	// ExPlat still counts a timed-out user in their assigned group, so the analysis needs to know
	// they saw `control`.
	useEffect( () => {
		if ( isEligible && decision?.timedOut && claimSiteOverviewUpsellTimeoutReport( experiment ) ) {
			recordTracksEvent( 'calypso_dashboard_site_overview_upsell_assignment_timeout', {
				experiment_name: name,
			} );
		}
	}, [ isEligible, decision, experiment, name, recordTracksEvent ] );

	if ( ! isEligible ) {
		return { isLoading: false, variation: 'control' };
	}
	if ( decision ) {
		return {
			isLoading: false,
			variation: decision.variation as SiteOverviewUpsellsVariation< E >,
		};
	}
	return { isLoading, variation: isLoading ? 'control' : loadedVariation };
}

export function useSiteOverviewUpsells( site: Site ) {
	const isEligible = isEligibleForSiteOverviewUpsells( site );

	return {
		planOffer: useSiteOverviewUpsell( 'planOffer', isEligible ),
		upgradeButton: useSiteOverviewUpsell( 'upgradeButton', isEligible ),
	};
}
