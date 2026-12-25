import { wpcom } from '../wpcom-fetcher';
import type { Agency, AgencyProfileUpdate } from './types';

/**
 * Updates the agency's public profile and returns the updated agency.
 */
export async function updateAgencyProfile(
	agencyId: number,
	update: AgencyProfileUpdate
): Promise< Agency > {
	return wpcom.req.put(
		{
			path: `/agency/${ agencyId }/profile`,
			apiNamespace: 'wpcom/v2',
			method: 'PUT',
		},
		update
	);
}
