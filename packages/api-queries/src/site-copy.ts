import { fetchSiteCopyInitialization } from '@automattic/api-core';
import { queryOptions } from '@tanstack/react-query';

export const siteCopyInitializationQuery = ( siteId: number ) =>
	queryOptions( {
		queryKey: [ 'site', siteId, 'copy', 'initialization' ],
		queryFn: () => fetchSiteCopyInitialization( siteId ),
		// A copy that has completed or failed stays that way.
		staleTime: ( query ) =>
			query.state.data?.status === 'completed' || query.state.data?.status === 'failed'
				? Infinity
				: 0,
	} );
