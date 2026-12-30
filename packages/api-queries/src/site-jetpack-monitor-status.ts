import { fetchSiteJetpackMonitorStatus } from '@automattic/api-core';
import { queryOptions } from '@tanstack/react-query';

export const siteJetpackMonitorStatusQuery = ( siteId: number ) =>
	queryOptions( {
		queryKey: [ 'site', siteId, 'jetpack-monitor-status' ],
		queryFn: () => fetchSiteJetpackMonitorStatus( siteId ),
		staleTime: 60 * 1000,
		// A stored status could report an outage that is over.
		meta: { persist: false },
	} );
