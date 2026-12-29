import { queryClient } from '@automattic/api-queries';
import { queryOptions } from '@tanstack/react-query';
import { loadExperimentAssignment } from 'calypso/lib/explat';
import {
	SITE_OVERVIEW_UPSELLS_EXPERIMENTS,
	isEligibleForSiteOverviewUpsells,
	normalizeSiteOverviewUpsellsVariation,
} from './experiments';
import type { SiteOverviewUpsellsExperiment, SiteOverviewUpsellsVariation } from './experiments';
import type { Site } from '@automattic/api-core';

// ExPlat can wait several seconds before it answers `control`. Past this, the overview shows
// `control` for the rest of the visit.
const MAX_WAIT_MS = 2000;
const TIMED_OUT = Symbol( 'timed out' );

export interface SiteOverviewUpsellDecision< E extends SiteOverviewUpsellsExperiment > {
	variation: SiteOverviewUpsellsVariation< E >;
	/** The assignment didn't arrive in time, so the user sees `control` whatever ExPlat assigned. */
	timedOut: boolean;
}

async function loadDecision< E extends SiteOverviewUpsellsExperiment >(
	experiment: E
): Promise< SiteOverviewUpsellDecision< E > > {
	let timer: ReturnType< typeof setTimeout > | undefined;
	const assignment = await Promise.race( [
		// Outside production ExPlat throws when it can't load an assignment.
		loadExperimentAssignment( SITE_OVERVIEW_UPSELLS_EXPERIMENTS[ experiment ].name ).catch(
			() => null
		),
		new Promise< typeof TIMED_OUT >( ( resolve ) => {
			timer = setTimeout( () => resolve( TIMED_OUT ), MAX_WAIT_MS );
		} ),
	] );
	clearTimeout( timer );

	if ( assignment === TIMED_OUT ) {
		return { variation: 'control', timedOut: true };
	}
	return {
		variation: normalizeSiteOverviewUpsellsVariation( experiment, assignment?.variationName ),
		timedOut: false,
	};
}

/**
 * What the user sees in an experiment. The first answer holds until the page reloads, so the layout
 * never switches under them: it never goes stale, and isn't persisted.
 */
export function siteOverviewUpsellQuery< E extends SiteOverviewUpsellsExperiment >(
	experiment: E
) {
	return queryOptions( {
		queryKey: [ 'site-overview-upsell', experiment ],
		queryFn: () => loadDecision( experiment ),
		staleTime: 'static',
		gcTime: Infinity,
		networkMode: 'always',
		meta: { persist: false },
	} );
}

/**
 * Settles an eligible site's assignments before the overview first renders, so the page opens on
 * the user's own variations.
 */
export async function ensureSiteOverviewUpsells( site: Site ): Promise< void > {
	if ( ! isEligibleForSiteOverviewUpsells( site ) ) {
		return;
	}

	await Promise.all( [
		queryClient.ensureQueryData( siteOverviewUpsellQuery( 'planOffer' ) ),
		queryClient.ensureQueryData( siteOverviewUpsellQuery( 'upgradeButton' ) ),
	] );
}
