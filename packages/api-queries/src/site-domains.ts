import { fetchSiteDomains } from '@automattic/api-core';
import { queryOptions } from '@tanstack/react-query';

/**
 * @deprecated use either domainQuery or domainsQuery or something else (we'll need separate endpoint to get emails)
 */
export const siteDomainsQuery = ( siteId: number ) =>
	queryOptions( {
		queryKey: [ 'site', siteId, 'domains' ],
		queryFn: () => fetchSiteDomains( siteId ),
	} );
