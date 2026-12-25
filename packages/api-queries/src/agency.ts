import { fetchAgency, fetchAgencyProgramStats, updateAgencyProfile } from '@automattic/api-core';
import { mutationOptions, queryOptions } from '@tanstack/react-query';
import { mergeIntoActiveAgency } from './agency-utils';
import type { Agency, AgencyProfileUpdate } from '@automattic/api-core';

type AgencyQueryResult = {
	id?: number;
	isClientUser: boolean;
	hasAgency: boolean;
};

export const agencyQuery = () =>
	queryOptions( {
		queryKey: [ 'agency' ] as const,
		queryFn: async () => {
			const data = await fetchAgency();
			let agency: AgencyQueryResult;

			if ( Array.isArray( data ) ) {
				agency = { id: data[ 0 ]?.id, isClientUser: false, hasAgency: data.length > 0 };
			} else {
				agency = {
					isClientUser: !! data.is_client_user,
					hasAgency: false,
				};
			}

			return agency;
		},
		// Agency membership rarely changes within a session, so we avoid
		// refetching on every mount, focus, and route-guard check.
		staleTime: 5 * 60 * 1000,
	} );

/**
 * Returns the active agency (the first one returned by the API), or null when
 * the current user is not an agency user.
 */
export const activeAgencyQuery = () =>
	queryOptions( {
		queryKey: [ 'agency', 'active' ] as const,
		queryFn: async (): Promise< Agency | null > => {
			const data = await fetchAgency();
			if ( Array.isArray( data ) ) {
				return data[ 0 ] ?? null;
			}
			return null;
		},
		// Not persisted: tier, influenced revenue and approval status change server-side
		// and are shown prominently on the overview, so a reload must revalidate them.
		meta: { persist: false },
		staleTime: 5 * 60 * 1000,
		retry: false,
	} );

export const agencyProgramStatsQuery = () =>
	queryOptions( {
		queryKey: [ 'agency', 'program-stats' ] as const,
		queryFn: fetchAgencyProgramStats,
	} );

export const agencyProfileMutation = ( agencyId: number ) =>
	mutationOptions( {
		meta: { statId: 'agcy-profile-update' },
		mutationFn: async ( update: AgencyProfileUpdate ) => {
			const agency = await updateAgencyProfile( agencyId, update );
			// A 2xx without the saved profile means the write didn't take;
			// surface it as an error instead of reporting success.
			if ( ! agency?.profile ) {
				throw new Error( 'The response did not include the saved profile.' );
			}
			return agency;
		},
		onSuccess: mergeIntoActiveAgency,
	} );
