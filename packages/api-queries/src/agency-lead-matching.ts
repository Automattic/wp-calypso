import {
	fetchAgencyLeadMatching,
	preserveIgnoredAgencyContacts,
	updateAgencyLeadMatching,
} from '@automattic/api-core';
import { mutationOptions, queryOptions } from '@tanstack/react-query';
import { queryClient } from './query-client';
import type { AgencyLeadMatchingProfile } from '@automattic/api-core';

export const agencyLeadMatchingQuery = ( agencyId: number ) =>
	queryOptions( {
		queryKey: [ 'agency', agencyId, 'lead-matching' ] as const,
		meta: { persist: false },
		queryFn: () => fetchAgencyLeadMatching( agencyId ),
		enabled: !! agencyId,
	} );

export const agencyLeadMatchingMutation = (
	agencyId: number,
	previousProfile?: AgencyLeadMatchingProfile | null
) =>
	mutationOptions( {
		meta: { statId: 'agcy-lead-matching-update' },
		mutationFn: async ( profile: AgencyLeadMatchingProfile ) => {
			const response = await updateAgencyLeadMatching( agencyId, profile );
			// The preferences are saved but not passed on to lead matching when
			// the sync fails, so a 2xx with a failed sync is an error too.
			if ( ! response?.lead_matching_profile || response.sync?.status === 'failed' ) {
				throw new Error( 'The lead matching preferences were not saved.' );
			}
			return {
				...response,
				lead_matching_profile: preserveIgnoredAgencyContacts(
					response.lead_matching_profile,
					previousProfile,
					response.ignored_contact_fields
				),
			};
		},
		onSuccess: ( response ) => {
			queryClient.setQueryData( agencyLeadMatchingQuery( agencyId ).queryKey, response );
		},
	} );
