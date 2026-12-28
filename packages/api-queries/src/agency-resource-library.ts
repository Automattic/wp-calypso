import { fetchAgencyEnablementResources, recordAgencyResourceEvent } from '@automattic/api-core';
import { mutationOptions, queryOptions } from '@tanstack/react-query';
import type { AgencyResourceEvent } from '@automattic/api-core';

/**
 * Enablement resources with the v2 taxonomy.
 */
export const agencyEnablementResourcesQuery = () =>
	queryOptions( {
		queryKey: [ 'agency', 'resources', 'v2' ] as const,
		queryFn: fetchAgencyEnablementResources,
		staleTime: 5 * 60 * 1000,
	} );

/**
 * Records engagement with a resource so it can be correlated to the agency.
 *
 * There is nothing to invalidate: the endpoint writes to the engagement log,
 * not to the resource list.
 */
export const agencyResourceEventMutation = ( agencyId: number ) =>
	mutationOptions( {
		meta: { statId: 'agcy-resource-record' },
		mutationFn: ( event: AgencyResourceEvent ) => recordAgencyResourceEvent( agencyId, event ),
	} );
