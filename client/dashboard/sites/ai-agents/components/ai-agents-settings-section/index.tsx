import { bigSkyPluginQuery, userSettingsQuery } from '@automattic/api-queries';
import config from '@automattic/calypso-config';
import { BigSkyLogo } from '@automattic/components/src/logos/big-sky-logo';
import { useQuery } from '@tanstack/react-query';
import { __experimentalVStack as VStack, Icon } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { plugins, tool } from '@wordpress/icons';
import { getSiteLevelEnabled } from '../../../../../me/mcp/utils';
import AgentLogoStack from '../../../../account/mcp/components/agent-logo-stack';
import RouterLinkSummaryButton from '../../../../components/router-link-summary-button';
import { SectionHeader } from '../../../../components/section-header';
import { SummaryButtonList } from '../../../../components/summary-button-list';
import type { Site } from '@automattic/api-core';

function getWordPressAgentBadge( isEnabled: boolean, isAvailable: boolean ) {
	if ( ! isAvailable ) {
		return { text: __( 'Upgrade required' ), intent: 'informational' as const };
	}
	return isEnabled
		? { text: __( 'Enabled' ), intent: 'stable' as const }
		: { text: __( 'Disabled' ), intent: 'none' as const };
}

/**
 * Renders the AI agents section of a site's settings, linking to its Permissions, Connect an AI agent and WordPress Agent screens.
 */
export default function AIAgentsSettingsSection( { site }: { site: Site } ) {
	const { data: userSettings } = useQuery( userSettingsQuery() );
	const { data: pluginStatus } = useQuery( bigSkyPluginQuery( site.ID ) );
	const isMcpEnabled = getSiteLevelEnabled( userSettings || {}, site.ID );
	const basePath = `/sites/${ site.slug }/settings`;

	return (
		<VStack spacing={ 3 }>
			<SectionHeader title={ __( 'AI agents' ) } level={ 3 } />
			<SummaryButtonList>
				{ config.isEnabled( 'mcp-settings' ) ? (
					<RouterLinkSummaryButton
						to={ `${ basePath }/agent-permissions` }
						title={ __( 'Permissions' ) }
						decoration={ <Icon icon={ tool } /> }
						badges={
							userSettings
								? [
										{
											text: isMcpEnabled ? __( 'Enabled' ) : __( 'Disabled' ),
											intent: isMcpEnabled ? ( 'stable' as const ) : ( 'none' as const ),
										},
									]
								: undefined
						}
					/>
				) : null }
				{ config.isEnabled( 'mcp-settings' ) ? (
					<RouterLinkSummaryButton
						to={ `${ basePath }/connect-ai-agent` }
						title={ __( 'Connect an AI agent' ) }
						decoration={ <Icon icon={ plugins } /> }
						suffix={ <AgentLogoStack /> }
					/>
				) : null }
				<RouterLinkSummaryButton
					to={ `${ basePath }/wordpress-agent` }
					title={ __( 'WordPress Agent' ) }
					decoration={ <BigSkyLogo.CentralLogo heartless size={ 24 } /> }
					badges={
						pluginStatus
							? [
									getWordPressAgentBadge(
										pluginStatus.enabled ?? false,
										pluginStatus.available ?? false
									),
								]
							: undefined
					}
				/>
			</SummaryButtonList>
		</VStack>
	);
}
