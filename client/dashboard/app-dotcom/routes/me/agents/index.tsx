import { mcpConnectionsQuery, userSettingsQuery } from '@automattic/api-queries';
import { BigSkyLogo } from '@automattic/components/src/logos/big-sky-logo';
import { formatNumber } from '@automattic/number-formatters';
import { useQuery, useSuspenseQuery } from '@tanstack/react-query';
import { Icon } from '@wordpress/components';
import { __, _n, sprintf } from '@wordpress/i18n';
import { plugins, tool } from '@wordpress/icons';
import { hasEnabledAccountTools } from '../../../../../me/mcp/utils';
import { getConnectAgents } from '../../../../account/mcp/utils/connect-agents';
import { PageHeader } from '../../../../components/page-header';
import PageLayout from '../../../../components/page-layout';
import RouterLinkSummaryButton from '../../../../components/router-link-summary-button';
import { SummaryButtonList } from '../../../../components/summary-button-list';

/**
 * Returns the badges for the user's connected AI agents: one per named agent, a count of the others, or "None".
 */
function getConnectionBadges( connections: string[], otherConnections: number ) {
	const agents = getConnectAgents();
	const badges = connections.flatMap( ( key ) => {
		const agent = agents.find( ( { key: agentKey } ) => agentKey === key );
		return agent ? [ { text: agent.name, intent: 'stable' as const } ] : [];
	} );

	if ( otherConnections > 0 ) {
		badges.push( {
			text: sprintf(
				/* translators: %s is the formatted number of other connected AI agents */
				_n( '%s other', '%s others', otherConnections ),
				formatNumber( otherConnections )
			),
			intent: 'stable' as const,
		} );
	}

	return badges.length ? badges : [ { text: __( 'None' ), intent: 'none' as const } ];
}

export default function AgentsScreen() {
	const { data: userSettings } = useSuspenseQuery( userSettingsQuery() );
	const isMcpEnabled = hasEnabledAccountTools( userSettings || {} );
	const { data: mcpConnections } = useQuery( mcpConnectionsQuery() );

	return (
		<PageLayout
			size="small"
			header={
				<PageHeader
					title={ __( 'Agents' ) }
					description={ __(
						'Build and edit your sites with the AI you prefer, or with the one built into WordPress.com.'
					) }
				/>
			}
		>
			<SummaryButtonList>
				<RouterLinkSummaryButton
					to="/me/agents/connect"
					title={ __( 'Connect your agent' ) }
					badges={
						mcpConnections &&
						getConnectionBadges(
							Array.isArray( mcpConnections.connections ) ? mcpConnections.connections : [],
							Number.isInteger( mcpConnections.other_connections )
								? mcpConnections.other_connections
								: 0
						)
					}
					decoration={ <Icon icon={ plugins } size={ 24 } /> }
				/>
				<RouterLinkSummaryButton
					to="/me/agents/wordpress-agent"
					title={ __( 'WordPress Agent' ) }
					decoration={ <BigSkyLogo.CentralLogo heartless size={ 24 } /> }
				/>
				<RouterLinkSummaryButton
					to="/me/agents/mcp"
					title={ __( 'MCP settings' ) }
					decoration={ <Icon icon={ tool } size={ 24 } /> }
					badges={ [
						{
							text: isMcpEnabled ? __( 'Enabled' ) : __( 'Disabled' ),
							intent: isMcpEnabled ? ( 'stable' as const ) : ( 'none' as const ),
						},
					] }
				/>
			</SummaryButtonList>
		</PageLayout>
	);
}
