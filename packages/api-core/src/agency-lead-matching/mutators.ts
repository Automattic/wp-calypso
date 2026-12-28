import { wpcom } from '../wpcom-fetcher';
import type { AgencyLeadMatchingProfile, AgencyLeadMatchingResponse } from './types';

/**
 * Replaces the agency's lead matching preferences with the given profile.
 */
export async function updateAgencyLeadMatching(
	agencyId: number,
	profile: AgencyLeadMatchingProfile
): Promise< AgencyLeadMatchingResponse > {
	return wpcom.req.put(
		{
			path: `/agency/${ agencyId }/lead-matching`,
			apiNamespace: 'wpcom/v2',
			method: 'PUT',
		},
		profile
	);
}
