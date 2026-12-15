import { userSettingsQuery, userSettingsMutation } from '@automattic/api-queries';
import { useSuspenseQuery, useMutation } from '@tanstack/react-query';
import { __ } from '@wordpress/i18n';
import {
	getOrdinaryTools,
	getOverridesToMatch,
	groupIntentKey,
} from '../../../../me/mcp/group-intents';
import { useMcpTracksAudienceProps } from '../../../../me/mcp/tracks';
import { getAccountMcpAbilities, getGroupDescriptors } from '../../../../me/mcp/utils';
import { useAnalytics } from '../../../app/analytics';
import { withSnackbar } from '../../../app/snackbars/with-snackbar';

/**
 * Returns whether MCP access is on for the account, and a function that turns it on or off.
 */
export function useMcpAccountAccess() {
	const { recordTracksEvent } = useAnalytics();
	const tracksAudienceProps = useMcpTracksAudienceProps();
	const { data: userSettings } = useSuspenseQuery( userSettingsQuery() );
	const mcpAbilities = getAccountMcpAbilities( userSettings || {} );
	const mcpEnabled = (
		Object.values( mcpAbilities ) as Array< { enabled: boolean; visible?: boolean } >
	 ).some( ( tool ) => tool.visible !== false && tool.enabled );

	const mutation = useMutation(
		withSnackbar( userSettingsMutation(), {
			success: __( 'Settings saved.' ),
			error: __( 'Failed to save settings.' ),
		} )
	);

	const setMcpEnabled = ( enabled: boolean, source: 'toggle' | 'connect_notice' = 'toggle' ) => {
		// Turning access on leaves opt-in tools alone. Turning it off includes them:
		// the server keeps an explicit per-tool choice until it's overwritten.
		const tools = Object.entries( mcpAbilities );
		const overrides = getOverridesToMatch(
			enabled ? getOrdinaryTools( tools ) : tools,
			enabled
		) as Record< string, boolean > | undefined;

		const groupIntents: Record< string, boolean > = { read: enabled, write: enabled };
		if ( ! enabled ) {
			getGroupDescriptors( userSettings || {} ).forEach( ( group ) => {
				groupIntents[ groupIntentKey( 'read', group.name ) ] = false;
				groupIntents[ groupIntentKey( 'write', group.name ) ] = false;
			} );
		}

		mutation.mutate(
			{
				mcp_abilities: {
					...( overrides && { account: overrides } ),
					group_intents: groupIntents,
				},
			} as any,
			{
				onSuccess: () => {
					recordTracksEvent( 'calypso_dashboard_mcp_account_toggled', {
						...tracksAudienceProps,
						enabled,
						source,
					} );
				},
			}
		);
	};

	return { mcpEnabled, setMcpEnabled, isSaving: mutation.isPending };
}
