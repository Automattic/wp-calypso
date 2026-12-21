import {
	fetchAgency,
	fetchAgencyLeadMatching,
	fetchAgencyProgramStats,
	fetchAgencyEnablementResources,
	recordAgencyResourceEvent,
	fetchAgencyScheduleCallLink,
	fetchAgencyApwdDiscountCode,
	fetchAgencyMcpSettings,
	preserveIgnoredAgencyContacts,
	updateAgencyLeadMatching,
	updateAgencyMcpSettings,
	updateAgencyPartnerDirectoryApplication,
	updateAgencyDashboardOptIn,
	updateAgencyProfile,
	uploadAgencyPartnerDirectoryLogo,
	fetchTipaltiIFrameUrl,
	fetchTipaltiPayee,
	submitAgencyPressablePremiumPlanReferral,
	submitAgencyVipPartnerOpportunity,
} from '@automattic/api-core';
import { queryOptions, mutationOptions } from '@tanstack/react-query';
import {
	applyAgencyOverrides,
	applyLeadMatchingOverride,
	isPrototypeControlsEnabled,
} from './prototype-overrides';
import { queryClient } from './query-client';
import type {
	Agency,
	AgencyDashboardOptInChoice,
	AgencyHostingReferral,
	AgencyLeadMatchingProfile,
	AgencyPartnerDirectoryApplicationUpdate,
	AgencyProfileUpdate,
	AgencyResourceEvent,
	AgencyVipPartnerOpportunity,
	McpSettings,
	McpSettingsUpdate,
} from '@automattic/api-core';

// Mirror the server's response shape so the optimistic snapshot matches what
// onSuccess later writes.
function applyMcpUpdate( previous: McpSettings, update: McpSettingsUpdate ): McpSettings {
	return {
		...previous,
		enabled: update.enabled ?? previous.enabled,
		available_abilities: previous.available_abilities.map( ( ability ) =>
			update.abilities && Object.prototype.hasOwnProperty.call( update.abilities, ability.name )
				? { ...ability, enabled: !! update.abilities[ ability.name ] }
				: ability
		),
	};
}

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

			if ( isPrototypeControlsEnabled() ) {
				// Development hack: the prototype controls stand in an agency for a test account.
				const active = applyAgencyOverrides( Array.isArray( data ) ? ( data[ 0 ] ?? null ) : null );
				agency = { id: active?.id, isClientUser: false, hasAgency: !! active };
			} else if ( Array.isArray( data ) ) {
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
				return applyAgencyOverrides( data[ 0 ] ?? null );
			}
			return applyAgencyOverrides( null );
		},
		// Not persisted: tier, influenced revenue and approval status change server-side
		// and are shown prominently on the overview, so a reload must revalidate them.
		meta: { persist: false },
		staleTime: 5 * 60 * 1000,
		retry: false,
	} );

/**
 * Lazily fetches the growth-accelerator "schedule a call" link for an agency.
 * Disabled by default; trigger with `refetch()` on user interaction.
 */
export const agencyScheduleCallLinkQuery = ( agencyId: number ) =>
	queryOptions( {
		queryKey: [ 'agency', agencyId, 'schedule-call-link' ] as const,
		queryFn: () => fetchAgencyScheduleCallLink( agencyId ),
		enabled: false,
		staleTime: 5 * 60 * 1000,
		retry: false,
	} );

/**
 * The agency's Advanced Professional WordPress Developer discount code, or null
 * when it has no active coupon.
 */
export const agencyApwdDiscountCodeQuery = ( agencyId: number ) =>
	queryOptions( {
		queryKey: [ 'agency', agencyId, 'apwd-discount-code' ] as const,
		queryFn: () => fetchAgencyApwdDiscountCode( agencyId ),
		// Matches the server's HubSpot cache.
		staleTime: 15 * 60 * 1000,
		retry: false,
		// The code works as a coupon, so it stays out of localStorage.
		meta: { persist: false },
	} );

export const agencyProgramStatsQuery = () =>
	queryOptions( {
		queryKey: [ 'agency', 'program-stats' ] as const,
		queryFn: fetchAgencyProgramStats,
	} );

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

export const tipaltiIFrameUrlQuery = ( agencyId: number ) =>
	queryOptions( {
		queryKey: [ 'agency', agencyId, 'tipalti-iframe-url' ] as const,
		queryFn: () => fetchTipaltiIFrameUrl( agencyId ),
		enabled: !! agencyId,
	} );

export const tipaltiPayeeQuery = ( agencyId: number ) =>
	queryOptions( {
		queryKey: [ 'agency', agencyId, 'tipalti-payee' ] as const,
		queryFn: () => fetchTipaltiPayee( agencyId ),
		enabled: !! agencyId,
	} );

// Merge rather than replace: the PUT responses may omit fields the
// GET provides (e.g. `user.capabilities`), which gate routes and menus.
const mergeIntoActiveAgency = ( agency: Agency ) => {
	queryClient.setQueryData( activeAgencyQuery().queryKey, ( previous ) =>
		previous ? { ...previous, ...agency } : agency
	);
};

export const agencyPartnerDirectoryApplicationMutation = ( agencyId: number ) =>
	mutationOptions( {
		meta: { statId: 'agcy-pd-application-update' },
		mutationFn: async ( update: AgencyPartnerDirectoryApplicationUpdate ) => {
			const agency = await updateAgencyPartnerDirectoryApplication( agencyId, update );
			// A 2xx without the saved application means the write didn't take;
			// surface it as an error instead of reporting success.
			if ( ! agency?.profile?.partner_directory_application?.status ) {
				throw new Error( 'The response did not include the saved application.' );
			}
			return agency;
		},
		onSuccess: mergeIntoActiveAgency,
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

export const agencyDashboardOptInMutation = ( agencyId: number | undefined ) =>
	mutationOptions( {
		meta: { statId: 'agcy-dashboard-opt-in-update' },
		mutationFn: ( value: AgencyDashboardOptInChoice ) => {
			if ( ! agencyId ) {
				throw new Error( 'No active agency found for the current user.' );
			}
			return updateAgencyDashboardOptIn( agencyId, value );
		},
		onSuccess: mergeIntoActiveAgency,
	} );

export const agencyPartnerDirectoryLogoMutation = ( agencyId: number ) =>
	mutationOptions( {
		meta: { statId: 'agcy-pd-logo-upload' },
		mutationFn: ( file: File ) => uploadAgencyPartnerDirectoryLogo( agencyId, file ),
	} );

export const agencyVipPartnerOpportunityMutation = ( agencyId: number ) =>
	mutationOptions( {
		meta: { statId: 'agcy-vip-opp-submit' },
		mutationFn: ( referral: AgencyVipPartnerOpportunity ) =>
			submitAgencyVipPartnerOpportunity( agencyId, referral ),
	} );

export const agencyPressablePremiumPlanReferralMutation = ( agencyId: number ) =>
	mutationOptions( {
		meta: { statId: 'agcy-press-prem-submit' },
		mutationFn: ( referral: AgencyHostingReferral ) =>
			submitAgencyPressablePremiumPlanReferral( agencyId, referral ),
	} );

export const agencyLeadMatchingQuery = ( agencyId: number ) =>
	queryOptions( {
		queryKey: [ 'agency', agencyId, 'lead-matching' ] as const,
		meta: { persist: false },
		queryFn: () => applyLeadMatchingOverride( agencyId, () => fetchAgencyLeadMatching( agencyId ) ),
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

export const mcpSettingsQuery = ( agencyId: number ) =>
	queryOptions( {
		queryKey: [ 'agency', agencyId, 'mcp-settings' ] as const,
		queryFn: () => fetchAgencyMcpSettings( agencyId ),
		enabled: !! agencyId,
	} );

export const agencyMcpSettingsMutation = ( agencyId: number ) => {
	const queryKey = mcpSettingsQuery( agencyId ).queryKey;
	return mutationOptions( {
		meta: { statId: 'agcy-mcp-settings-update' },
		mutationFn: ( update: McpSettingsUpdate ) => updateAgencyMcpSettings( agencyId, update ),
		onMutate: async ( update: McpSettingsUpdate ) => {
			await queryClient.cancelQueries( { queryKey } );
			const previous = queryClient.getQueryData< McpSettings >( queryKey );
			if ( previous ) {
				queryClient.setQueryData( queryKey, applyMcpUpdate( previous, update ) );
			}
			return { previous };
		},
		onError: (
			_error: unknown,
			_update: McpSettingsUpdate,
			context?: { previous?: McpSettings }
		) => {
			if ( context?.previous ) {
				queryClient.setQueryData( queryKey, context.previous );
			}
		},
		onSuccess: ( data: McpSettings ) => {
			queryClient.setQueryData( queryKey, data );
		},
	} );
};
