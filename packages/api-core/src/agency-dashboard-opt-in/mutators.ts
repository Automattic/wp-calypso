import { wpcom } from '../wpcom-fetcher';
import type { AgencyDashboardOptInChoice } from './types';
import type { Agency } from '../agency/types';

/**
 * Moves the agency to the Multi-site Dashboard, or back, and returns the updated agency.
 */
export async function updateAgencyDashboardOptIn(
	agencyId: number,
	value: AgencyDashboardOptInChoice
): Promise< Agency > {
	return wpcom.req.post( {
		path: `/agency/${ agencyId }/dashboard-opt-in`,
		apiNamespace: 'wpcom/v2',
		body: { value },
	} );
}
