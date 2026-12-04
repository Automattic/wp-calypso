import { domainsQuery, queryClient } from '@automattic/api-queries';
import { loadExperimentAssignment } from 'calypso/lib/explat';
import {
	SITE_OVERVIEW_UPSELLS_EXPERIMENT,
	isEligibleForSiteOverviewUpsells,
	normalizeSiteOverviewUpsellsVariation,
} from '../../utils/site-overview-upsells';
import type { Site } from '@automattic/api-core';

// ExPlat waits up to ten seconds before it answers `control`. Past this, the overview renders
// without its cards and shows them once the assignment arrives.
const MAX_WAIT_MS = 2000;

function wait( ms: number ) {
	return new Promise< null >( ( resolve ) => setTimeout( () => resolve( null ), ms ) );
}

/**
 * Loads an eligible site's assignment before the overview first renders, so the page opens on
 * the site's own variation. ExPlat answers `control` when it can't reach the server.
 *
 * In `domain_card` it also loads the user's domains, which decide whether the Domain card offers a
 * domain or shows the site's own, so the card doesn't change after it first renders.
 */
export async function loadSiteOverviewUpsells( site: Site ): Promise< void > {
	if ( ! isEligibleForSiteOverviewUpsells( site ) ) {
		return;
	}

	const assignment = await Promise.race( [
		loadExperimentAssignment( SITE_OVERVIEW_UPSELLS_EXPERIMENT ),
		wait( MAX_WAIT_MS ),
	] );

	if ( normalizeSiteOverviewUpsellsVariation( assignment?.variationName ) === 'domain_card' ) {
		await queryClient.ensureQueryData( domainsQuery() ).catch( () => {
			// Without domains, the card offers one.
		} );
	}
}
