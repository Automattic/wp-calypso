import { loadExperimentAssignment } from 'calypso/lib/explat';
import {
	SITE_OVERVIEW_UPSELLS_EXPERIMENTS,
	isEligibleForSiteOverviewUpsells,
} from '../../utils/site-overview-upsells';
import type { SiteOverviewUpsellsExperiment } from '../../utils/site-overview-upsells';
import type { Site } from '@automattic/api-core';

// ExPlat waits up to ten seconds before it answers `control`. Past this, the overview shows
// `control` for the rest of the visit.
const MAX_WAIT_MS = 2000;

// Experiments whose assignment didn't arrive in time. A late answer must not switch the layout
// under the user, so they stay on `control` until the page reloads.
const timedOut = new Set< SiteOverviewUpsellsExperiment >();

export function hasSiteOverviewUpsellTimedOut( experiment: SiteOverviewUpsellsExperiment ) {
	return timedOut.has( experiment );
}

function wait( ms: number ) {
	return new Promise< null >( ( resolve ) => setTimeout( () => resolve( null ), ms ) );
}

async function settle( experiment: SiteOverviewUpsellsExperiment ) {
	if ( timedOut.has( experiment ) ) {
		return;
	}

	const assignment = await Promise.race( [
		loadExperimentAssignment( SITE_OVERVIEW_UPSELLS_EXPERIMENTS[ experiment ].name ),
		wait( MAX_WAIT_MS ),
	] );

	if ( ! assignment ) {
		timedOut.add( experiment );
	}
}

/**
 * Loads an eligible site's assignments before the overview first renders, so the page opens on
 * the user's own variations. ExPlat answers `control` when it can't reach the server.
 */
export async function loadSiteOverviewUpsells( site: Site ): Promise< void > {
	if ( ! isEligibleForSiteOverviewUpsells( site ) ) {
		return;
	}

	await Promise.all( [ settle( 'planOffer' ), settle( 'upgradeButton' ) ] );
}

export function resetSiteOverviewUpsellsTimeoutsForTesting() {
	timedOut.clear();
}
