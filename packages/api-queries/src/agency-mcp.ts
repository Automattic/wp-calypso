import { fetchAgencyMcpSettings, updateAgencyMcpSettings } from '@automattic/api-core';
import { mutationOptions, queryOptions } from '@tanstack/react-query';
import { queryClient } from './query-client';
import type { McpSettings, McpSettingsUpdate } from '@automattic/api-core';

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
