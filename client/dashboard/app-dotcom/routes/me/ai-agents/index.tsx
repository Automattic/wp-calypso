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
					title={ __( 'AI agents' ) }
					description={ __(
						'Build and edit your sites with the AI you prefer, or with the one built into WordPress.com.'
					) }
				/>
			}
		>
			<SummaryButtonList>
				<RouterLinkSummaryButton
					to="/me/ai-agents/permissions"
					title={ __( 'Permissions' ) }
					decoration={ <Icon icon={ tool } size={ 24 } /> }
					badges={ [
						{
							text: isMcpEnabled ? __( 'Enabled' ) : __( 'Disabled' ),
							intent: isMcpEnabled ? ( 'stable' as const ) : ( 'none' as const ),
						},
					] }
				/>
				<RouterLinkSummaryButton
					to="/me/ai-agents/connect"
					title={ __( 'Connected agents' ) }
					decoration={ <Icon icon={ plugins } size={ 24 } /> }
				/>
				<RouterLinkSummaryButton
					to="/me/ai-agents/wordpress-agent"
					title={ __( 'WordPress Agent' ) }
					decoration={ <BigSkyLogo.CentralLogo heartless size={ 24 } /> }
				/>
			</SummaryButtonList>
		</PageLayout>
	);
}
