import { wpcom } from '../wpcom-fetcher';
import type { HostingUpdateSchedulesResponse, SiteUpdateSchedulesResponse } from './types';

// Single-site list
export async function fetchSiteUpdateSchedules(
	siteId: number
): Promise< SiteUpdateSchedulesResponse > {
	return await wpcom.req.get( {
		path: `/sites/${ siteId }/update-schedules`,
		apiNamespace: 'wpcom/v2',
	} );
}

// Multisite list (aggregated by hosting endpoint)
export async function fetchHostingUpdateSchedules(): Promise< HostingUpdateSchedulesResponse > {
	return await wpcom.req.get( {
		path: '/hosting/update-schedules',
		apiNamespace: 'wpcom/v2',
	} );
}
