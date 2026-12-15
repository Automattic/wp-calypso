import { userSettingsQuery } from '@automattic/api-queries';
import { BigSkyLogo } from '@automattic/components/src/logos/big-sky-logo';
import { useSuspenseQuery } from '@tanstack/react-query';
import { Icon } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { plugins, tool } from '@wordpress/icons';
import { hasEnabledAccountTools } from '../../../../../me/mcp/utils';
import { PageHeader } from '../../../../components/page-header';
import PageLayout from '../../../../components/page-layout';
import RouterLinkSummaryButton from '../../../../components/router-link-summary-button';
import { SummaryButtonList } from '../../../../components/summary-button-list';

export default function AgentsScreen() {
	const { data: userSettings } = useSuspenseQuery( userSettingsQuery() );
	const isMcpEnabled = hasEnabledAccountTools( userSettings || {} );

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
				<RouterLinkSummaryButton
					to="/me/agents/connect"
					title={ __( 'Connected agents' ) }
					badges={
						isMcpEnabled
							? undefined
							: [ { text: __( 'Enable MCP settings' ), intent: 'medium' as const } ]
					}
					decoration={ <Icon icon={ plugins } size={ 24 } /> }
				/>
				<RouterLinkSummaryButton
					to="/me/agents/wordpress-agent"
					title={ __( 'WordPress Agent' ) }
					decoration={ <BigSkyLogo.CentralLogo heartless size={ 24 } /> }
				/>
			</SummaryButtonList>
		</PageLayout>
	);
}
