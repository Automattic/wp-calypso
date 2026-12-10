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

export interface SiteOverviewUpsellDecision {
	variation: SiteOverviewUpsellsVariation< SiteOverviewUpsellsExperiment >;
	/** The assignment didn't arrive in time, so the user sees `control` whatever ExPlat assigned. */
	timedOut: boolean;
}

// The first outcome of each experiment holds until the page reloads, so the layout never switches
// under the user: a late assignment can't replace a timeout, and a timeout can't replace a variation
// already shown.
const decisions = new Map< SiteOverviewUpsellsExperiment, SiteOverviewUpsellDecision >();
const pending = new Map< SiteOverviewUpsellsExperiment, Promise< void > >();
const listeners = new Set< () => void >();
const reportedTimeouts = new Set< SiteOverviewUpsellsExperiment >();
let generation = 0;

export function getSiteOverviewUpsellDecision( experiment: SiteOverviewUpsellsExperiment ) {
	return decisions.get( experiment );
}

export function subscribeToSiteOverviewUpsellDecisions( listener: () => void ) {
	listeners.add( listener );
	return () => {
		listeners.delete( listener );
	};
}

export function decideSiteOverviewUpsell(
	experiment: SiteOverviewUpsellsExperiment,
	decision: SiteOverviewUpsellDecision
) {
	if ( decisions.has( experiment ) ) {
		return;
	}
	decisions.set( experiment, decision );
	listeners.forEach( ( listener ) => listener() );
}

/**
 * True the first time it's called for an experiment, so its timeout is reported once per visit.
 */
export function claimSiteOverviewUpsellTimeoutReport( experiment: SiteOverviewUpsellsExperiment ) {
	if ( reportedTimeouts.has( experiment ) ) {
		return false;
	}
	reportedTimeouts.add( experiment );
	return true;
}

/**
 * Waits for an experiment's assignment, at most two seconds, and records the outcome. Calls for the
 * same experiment share one wait.
 */
export function settleSiteOverviewUpsell(
	experiment: SiteOverviewUpsellsExperiment
): Promise< void > {
	if ( decisions.has( experiment ) ) {
		return Promise.resolve();
	}

	let settling = pending.get( experiment );
	if ( ! settling ) {
		const startedIn = generation;
		settling = ( async () => {
			let timer: ReturnType< typeof setTimeout > | undefined;
			const timeout = new Promise< typeof TIMED_OUT >( ( resolve ) => {
				timer = setTimeout( () => resolve( TIMED_OUT ), MAX_WAIT_MS );
			} );
			const assignment = await Promise.race( [
				loadExperimentAssignment( SITE_OVERVIEW_UPSELLS_EXPERIMENTS[ experiment ].name ),
				timeout,
			] );
			clearTimeout( timer );
			if ( startedIn !== generation ) {
				return;
			}

			decideSiteOverviewUpsell(
				experiment,
				assignment === TIMED_OUT
					? { variation: 'control', timedOut: true }
					: {
							variation: normalizeSiteOverviewUpsellsVariation(
								experiment,
								assignment?.variationName
							),
							timedOut: false,
						}
			);
		} )().finally( () => {
			if ( pending.get( experiment ) === settling ) {
				pending.delete( experiment );
			}
		} );
		pending.set( experiment, settling );
	}

	return settling;
}

/**
 * Loads an eligible site's assignments before the overview first renders, so the page opens on
 * the user's own variations. ExPlat answers `control` when it can't reach the server.
 */
export async function loadSiteOverviewUpsells( site: Site ): Promise< void > {
	if ( ! isEligibleForSiteOverviewUpsells( site ) ) {
		return;
	}

	await Promise.all( [
		settleSiteOverviewUpsell( 'planOffer' ),
		settleSiteOverviewUpsell( 'upgradeButton' ),
	] );
}

export function resetSiteOverviewUpsellsForTesting() {
	generation++;
	decisions.clear();
	pending.clear();
	listeners.clear();
	reportedTimeouts.clear();
}
