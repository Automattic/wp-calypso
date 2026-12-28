import { wpcom } from '../wpcom-fetcher';
import type { AgencyEnablementResourcesResponse } from './types';

/**
 * Fetches enablement resources with the v2 taxonomy.
 */
export async function fetchAgencyEnablementResources(): Promise< AgencyEnablementResourcesResponse > {
	return wpcom.req.get( {
		path: '/agency/resources/v2',
		apiNamespace: 'wpcom/v2',
	} );
}
