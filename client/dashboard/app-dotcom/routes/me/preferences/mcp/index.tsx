import {
	userPreferenceMutation,
	userPreferenceQuery,
	userSettingsQuery,
	userSettingsMutation,
} from '@automattic/api-queries';
import config from '@automattic/calypso-config';
import { formatNumber } from '@automattic/number-formatters';
import { useSuspenseQuery, useMutation } from '@tanstack/react-query';
import { Icon, ToggleControl } from '@wordpress/components';
import { __, _n, sprintf } from '@wordpress/i18n';
import { seen, pencil, notAllowed, globe } from '@wordpress/icons';
import { Stack } from '@wordpress/ui';
import {
	getOrdinaryTools,
	getOverridesToMatch,
	groupIntentKey,
} from '../../../../../../me/mcp/group-intents';
import { useMcpTracksAudienceProps } from '../../../../../../me/mcp/tracks';
import {
	getAccountMcpAbilities,
	getDisabledSiteIds,
	getEnabledSiteIds,
	getGroupDescriptors,
} from '../../../../../../me/mcp/utils';
import McpConnectCard from '../../../../../account/mcp/components/mcp-connect-card';
import { isWriteTool } from '../../../../../account/mcp/utils/categories';
import { useAnalytics } from '../../../../../app/analytics';
import Breadcrumbs from '../../../../../app/breadcrumbs';
import { withSnackbar } from '../../../../../app/snackbars/with-snackbar';
import { Card, CardBody, CardDivider } from '../../../../../components/card';
import ComponentViewTracker from '../../../../../components/component-view-tracker';
import { PageHeader } from '../../../../../components/page-header';
import PageLayout from '../../../../../components/page-layout';
import RouterLinkSummaryButton from '../../../../../components/router-link-summary-button';
import { SectionHeader } from '../../../../../components/section-header';

import './style.scss';

interface McpAbility {
	title: string;
	description: string;
	enabled: boolean;
	category?: string;
	category_label?: string;
	type?: string;
	readonly?: boolean;
	visible?: boolean;
	annotations?: Record< string, unknown >;
}

function getReadBadge( tools: Array< [ string, McpAbility ] > ) {
	if ( tools.length === 0 ) {
		return { text: __( 'All enabled' ), intent: 'stable' as const };
	}
	const enabledCount = tools.filter( ( [ , tool ] ) => tool.enabled ).length;
	if ( enabledCount === tools.length ) {
		return { text: __( 'All enabled' ), intent: 'stable' as const };
	}
	if ( enabledCount === 0 ) {
		return { text: __( 'None enabled' ), intent: 'none' as const };
	}
	return {
		/* translators: %1$d is the number of enabled tools, %2$d is the total number of tools */
		text: sprintf( __( '%1$d of %2$d enabled' ), enabledCount, tools.length ),
		intent: 'informational' as const,
	};
}

function getWriteBadge( tools: Array< [ string, McpAbility ] > ) {
	if ( tools.length === 0 ) {
		return { text: __( 'All enabled' ), intent: 'stable' as const };
	}
	const enabledCount = tools.filter( ( [ , tool ] ) => tool.enabled ).length;
	if ( enabledCount === tools.length ) {
		return { text: __( 'All enabled' ), intent: 'stable' as const };
	}
	if ( enabledCount === 0 ) {
		return { text: __( 'Disabled' ), intent: 'none' as const };
	}
	return {
		/* translators: %1$d is the number of enabled tools, %2$d is the total number of tools */
		text: sprintf( __( '%1$d of %2$d enabled' ), enabledCount, tools.length ),
		intent: 'informational' as const,
	};
}

function McpComponent() {
	const { recordTracksEvent } = useAnalytics();
	const tracksAudienceProps = useMcpTracksAudienceProps();
	const { data: userSettings } = useSuspenseQuery( userSettingsQuery() );
	const { data: siteToolsDisabled } = useSuspenseQuery(
		userPreferenceQuery( 'agents_manager_webmcp_disabled' )
	);
	const mcpAbilities = getAccountMcpAbilities( userSettings || {} );
	const availableTools = (
		Object.entries( mcpAbilities ) as Array< [ string, McpAbility ] >
	 ).filter( ( [ , tool ] ) => tool.visible !== false );
	const mcpEnabled =
		availableTools.length > 0 && availableTools.some( ( [ , tool ] ) => tool.enabled );

	const readTools = availableTools.filter( ( [ toolId, tool ] ) => ! isWriteTool( toolId, tool ) );
	const writeTools = availableTools.filter( ( [ toolId, tool ] ) => isWriteTool( toolId, tool ) );

	const disabledSiteIds = getDisabledSiteIds( userSettings || {} );
	const enabledSiteIds = getEnabledSiteIds( userSettings || {} );

	const exceptionCount = disabledSiteIds.length;
	const exceptionBadge =
		exceptionCount > 0
			? {
					text: sprintf(
						/* translators: %s is the formatted number of site exceptions */
						_n( '%s exception', '%s exceptions', exceptionCount ),
						formatNumber( exceptionCount )
					),
					intent: 'low' as const,
				}
			: { text: __( 'No exceptions' ), intent: 'none' as const };

	const addSiteBadge =
		enabledSiteIds.length > 0
			? {
					text: sprintf(
						/* translators: %s is the formatted number of sites with MCP access */
						_n( '%s site', '%s sites', enabledSiteIds.length ),
						formatNumber( enabledSiteIds.length )
					),
					intent: 'stable' as const,
				}
			: { text: __( 'No sites added' ), intent: 'none' as const };

	const readBadge = getReadBadge( readTools );
	const writeBadge = getWriteBadge( writeTools );

	const mutation = useMutation(
		withSnackbar( userSettingsMutation(), {
			success: __( 'Settings saved.' ),
			error: __( 'Failed to save settings.' ),
		} )
	);

	const siteToolsMutation = useMutation(
		withSnackbar( userPreferenceMutation( 'agents_manager_webmcp_disabled' ), {
			success: __( 'Settings saved.' ),
			error: __( 'Failed to save settings.' ),
		} )
	);

	const handleSiteToolsToggle = ( enabled: boolean ) => {
		siteToolsMutation.mutate( ! enabled, {
			onSuccess: () => {
				recordTracksEvent( 'calypso_dashboard_mcp_site_tools_toggled', {
					...tracksAudienceProps,
					enabled,
				} );
			},
		} );
	};

	const handleMcpToggle = ( enabled: boolean, source: 'toggle' | 'connect_notice' = 'toggle' ) => {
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

	if ( ! config.isEnabled( 'mcp-settings' ) ) {
		return null;
	}

	return (
		<PageLayout
			size="small"
			header={
				<PageHeader
					title={ __( 'AI and MCP' ) }
					description={ __(
						'Control how external AI agents interact with your WordPress.com account and sites.'
					) }
					prefix={ <Breadcrumbs length={ 2 } /> }
				/>
			}
		>
			<ComponentViewTracker
				eventName="calypso_dashboard_mcp_view"
				properties={ tracksAudienceProps }
			/>
			<McpConnectCard
				mcpEnabled={ mcpEnabled }
				addedSiteCount={ enabledSiteIds.length }
				onTurnOn={ () => handleMcpToggle( true, 'connect_notice' ) }
				isTurningOn={ mutation.isPending }
			/>
			<Card className="mcp-preferences__access-card">
				<CardBody>
					<Stack direction="column" gap="lg">
						<SectionHeader
							level={ 3 }
							title={ __( 'External AI agent access' ) }
							description={ __(
								'Allow external AI agents to access your WordPress.com account and sites via MCP.'
							) }
						/>
						<ToggleControl
							__nextHasNoMarginBottom
							checked={ mcpEnabled }
							disabled={ mutation.isPending }
							label={ __( 'Enable MCP access' ) }
							onChange={ ( checked ) => handleMcpToggle( checked ) }
						/>
					</Stack>
				</CardBody>

				{ mcpEnabled && (
					<>
						<CardDivider />
						<RouterLinkSummaryButton
							to="/me/preferences/mcp/read"
							density="medium"
							title={ __( 'Read' ) }
							decoration={ <Icon icon={ seen } size={ 24 } /> }
							badges={ [ readBadge ] }
						/>
						<RouterLinkSummaryButton
							to="/me/preferences/mcp/write"
							density="medium"
							title={ __( 'Write' ) }
							decoration={ <Icon icon={ pencil } size={ 24 } /> }
							badges={ [ writeBadge ] }
						/>
						<RouterLinkSummaryButton
							to="/me/preferences/mcp/mcp-sites"
							density="medium"
							title={ __( 'Site exceptions' ) }
							decoration={ <Icon icon={ notAllowed } size={ 24 } /> }
							badges={ [ exceptionBadge ] }
						/>
					</>
				) }
				{ ! mcpEnabled && (
					<>
						<CardDivider />
						<RouterLinkSummaryButton
							to="/me/preferences/mcp/mcp-sites"
							density="medium"
							title={ __( 'Add to specific sites' ) }
							decoration={ <Icon icon={ globe } size={ 24 } /> }
							badges={ [ addSiteBadge ] }
						/>
					</>
				) }
			</Card>
			<Card>
				<CardBody>
					<ToggleControl
						__nextHasNoMarginBottom
						checked={ ! siteToolsDisabled }
						disabled={ siteToolsMutation.isPending }
						label={ __( 'Enable site tools for AI agents' ) }
						help={ __(
							'AI agents in your browser, like ChatGPT, can use WebMCP to work on the pages you open.'
						) }
						onChange={ handleSiteToolsToggle }
					/>
				</CardBody>
			</Card>
		</PageLayout>
	);
}

export default McpComponent;
