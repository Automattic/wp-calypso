import { wpcom } from '../wpcom-fetcher';
import type { AgencyLeadMatchingResponse } from './types';

export async function fetchAgencyLeadMatching(
	agencyId: number
): Promise< AgencyLeadMatchingResponse > {
	return wpcom.req.get( {
		path: `/agency/${ agencyId }/lead-matching`,
		apiNamespace: 'wpcom/v2',
	} );
}
