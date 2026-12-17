import { type McpAbility, type Site } from '@automattic/api-core';
import {
	siteAbilitiesQuery,
	userSettingsMutation,
	userSettingsQuery,
} from '@automattic/api-queries';
import config from '@automattic/calypso-config';
import languages from '@automattic/languages';
import { useMutation, useQuery, useSuspenseQuery } from '@tanstack/react-query';
import { __, sprintf } from '@wordpress/i18n';
import { getOrdinaryTools } from '../../../../me/mcp/group-intents';
import { useMcpTracksAudienceProps } from '../../../../me/mcp/tracks';
import {
	getAccountMcpAbilities,
	getEnabledSiteIds,
	getGroupIntents,
	getSiteContextToolIds,
	getSiteLevelEnabled,
	getSiteMcpAbilities,
	getSiteRemoteGroups,
	isRemoteAbilityEnabled,
	isRemoteKeyEnabled,
	isSiteMcpToolEnabled,
	mergeSiteMcpAbilities,
} from '../../../../me/mcp/utils';
import { isWriteTool } from '../../../account/mcp/utils/categories';
import { useAnalytics } from '../../../app/analytics';
import { useLocale } from '../../../app/locale';
import { withSnackbar } from '../../../app/snackbars/with-snackbar';
import { collectNamespaces } from '../../ai-tools/components/remote-abilities-section';

/**
 * Badge for one access level, spanning wpcom tools and the site's published
 * abilities on the same page.
 */
function getAccessBadge( total: number, enabledCount: number ) {
	if ( total === 0 ) {
		return { text: __( 'All enabled' ), intent: 'stable' as const };
	}
	if ( enabledCount === total ) {
		return { text: __( 'All enabled' ), intent: 'stable' as const };
	}
	if ( enabledCount === 0 ) {
		return { text: __( 'Disabled' ), intent: 'none' as const };
	}
	return {
		/* translators: %1$d is the number of enabled tools, %2$d is the total number of tools */
		text: sprintf( __( '%1$d of %2$d enabled' ), enabledCount, total ),
		intent: 'informational' as const,
	};
}

/**
 * Returns whether connected agents can access a site, a function that turns that on or off, and the site's Read and Write badges.
 */
export function useSiteAgentPermissions( site: Site ) {
	const { recordTracksEvent } = useAnalytics();
	const tracksAudienceProps = useMcpTracksAudienceProps();
	const { data: userSettings } = useSuspenseQuery( userSettingsQuery() );
	const isMcpEnabled = getSiteLevelEnabled( userSettings || {}, site.ID );

	const accountAbilities = getAccountMcpAbilities( userSettings || {} );
	const siteContextToolIds = getSiteContextToolIds( userSettings || {} );
	const siteAbilities = getSiteMcpAbilities( userSettings || {}, site.ID );
	const siteAccountAbilities = siteContextToolIds.size
		? Object.fromEntries(
				Object.entries( accountAbilities ).filter( ( [ id ] ) => siteContextToolIds.has( id ) )
			)
		: accountAbilities;
	const mcpAbilities = mergeSiteMcpAbilities( siteAccountAbilities, siteAbilities );
	// With nothing saved for the site, a tool follows the account while sites are on by default.
	const hasSiteAbilityOverrides = Object.keys( siteAbilities ).length > 0;
	const siteGrantsReads = getEnabledSiteIds( userSettings || {} ).includes( site.ID );
	const defaultToolEnabled = userSettings?.mcp_abilities?.site_level_enabled_default ?? false;
	const availableTools = ( Object.entries( mcpAbilities ) as Array< [ string, McpAbility ] > )
		.filter( ( [ , tool ] ) => tool.visible !== false )
		.map( ( [ toolId, tool ] ): [ string, McpAbility ] => [
			toolId,
			{
				...tool,
				enabled: isSiteMcpToolEnabled(
					tool,
					hasSiteAbilityOverrides,
					defaultToolEnabled,
					siteGrantsReads
				),
			},
		] );
	const readTools = availableTools.filter( ( [ toolId, tool ] ) => ! isWriteTool( toolId, tool ) );
	const writeTools = availableTools.filter( ( [ toolId, tool ] ) => isWriteTool( toolId, tool ) );
	const ordinaryReadTools = getOrdinaryTools( readTools );
	const ordinaryWriteTools = getOrdinaryTools( writeTools );
	const enabledToolCount = ( tools: Array< [ string, McpAbility ] > ) =>
		tools.filter( ( [ , tool ] ) => tool.enabled ).length;

	// The badges span the site-published abilities on the subpages too, so "All
	// enabled" can't appear while any of those is off.
	const localeSlug = useLocale();
	const wpLocale = languages.find( ( { langSlug } ) => langSlug === localeSlug )?.wpLocale;
	const savedRemoteGroups = getSiteRemoteGroups( userSettings || {}, site.ID );
	const remoteOptIn = userSettings?.mcp_abilities?.remote_abilities_requiring_opt_in;
	const { data: remoteAbilities } = useQuery( {
		...siteAbilitiesQuery( site.ID, wpLocale || undefined ),
		enabled: config.isEnabled( 'mcp-settings' ) && isMcpEnabled && !! site.jetpack,
	} );
	// Count published abilities individually; an ability counts as enabled when
	// its group key is allowed. Saved-only groups (catalog unreachable) fall
	// back to counting their keys.
	const remoteCounts = ( category: 'read' | 'write' ) => {
		const ordinaryTools = category === 'read' ? ordinaryReadTools : ordinaryWriteTools;
		// The server refuses published abilities of a category the account turned off.
		const defaultEnabled =
			isMcpEnabled &&
			getGroupIntents( userSettings || {} )[ category ] !== false &&
			ordinaryTools.length > 0 &&
			enabledToolCount( ordinaryTools ) === ordinaryTools.length;
		let total = 0;
		let enabled = 0;
		collectNamespaces( remoteAbilities, savedRemoteGroups, category ).forEach( ( group ) => {
			if ( group.abilities.length > 0 ) {
				total += group.abilities.length;
				enabled += group.abilities.filter( ( ability ) =>
					isRemoteAbilityEnabled(
						savedRemoteGroups,
						ability.name,
						ability.meta?.annotations,
						defaultEnabled,
						remoteOptIn
					)
				).length;
				return;
			}
			total += group.keys.length + group.abilityKeys.length;
			enabled += [ ...group.keys, ...group.abilityKeys ].filter( ( key ) =>
				isRemoteKeyEnabled( savedRemoteGroups, key, defaultEnabled )
			).length;
		} );
		return { total, enabled };
	};
	const readRemote = remoteCounts( 'read' );
	const writeRemote = remoteCounts( 'write' );
	const readBadge = getAccessBadge(
		readTools.length + readRemote.total,
		enabledToolCount( readTools ) + readRemote.enabled
	);
	const writeBadge = getAccessBadge(
		writeTools.length + writeRemote.total,
		enabledToolCount( writeTools ) + writeRemote.enabled
	);
	const mcpMutation = useMutation(
		withSnackbar( userSettingsMutation(), {
			success: isMcpEnabled
				? __( 'Connected agents can no longer access this site.' )
				: __( 'Connected agents can now access this site.' ),
			error: __( 'Failed to save permissions.' ),
		} )
	);

	const handleMcpToggle = ( enabled: boolean ) => {
		const abilities: Record< string, boolean > = {};
		if ( enabled ) {
			// Auto-enable the ordinary read tools; leave write and opt-in tools unset (not explicitly disabled).
			ordinaryReadTools.forEach( ( [ toolId ] ) => {
				abilities[ toolId ] = true;
			} );
		}
		// When disabling, send abilities: {} to clear all site-level tool access.
		mcpMutation.mutate(
			{
				mcp_abilities: {
					sites: [
						{
							blog_id: site.ID,
							site_level_enabled: enabled,
							abilities,
						},
					],
				},
			},
			{
				onSuccess: () => {
					recordTracksEvent( 'calypso_dashboard_mcp_site_toggled', {
						...tracksAudienceProps,
						enabled,
						site_id: site.ID,
					} );
				},
			}
		);
	};

	return {
		isMcpEnabled,
		setMcpEnabled: handleMcpToggle,
		isSaving: mcpMutation.isPending,
		readBadge,
		writeBadge,
	};
}
