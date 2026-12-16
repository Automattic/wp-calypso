import { bigSkyPluginQuery, siteBySlugQuery, userSettingsQuery } from '@automattic/api-queries';
import config from '@automattic/calypso-config';
import { BigSkyLogo } from '@automattic/components/src/logos/big-sky-logo';
import { useSuspenseQuery } from '@tanstack/react-query';
import { Icon } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { plugins, tool } from '@wordpress/icons';
import { getSiteLevelEnabled } from '../../../../../../me/mcp/utils';
import { PageHeader } from '../../../../../components/page-header';
import PageLayout from '../../../../../components/page-layout';
import RouterLinkSummaryButton from '../../../../../components/router-link-summary-button';
import { SummaryButtonList } from '../../../../../components/summary-button-list';

function getWordPressAgentBadge( isEnabled: boolean, isAvailable: boolean ) {
	if ( ! isAvailable ) {
		return { text: __( 'Upgrade required' ), intent: 'informational' as const };
	}
	return isEnabled
		? { text: __( 'Enabled' ), intent: 'stable' as const }
		: { text: __( 'Disabled' ), intent: 'none' as const };
}

export default function SiteAIAgentsScreen( { siteSlug }: { siteSlug: string } ) {
	const { data: site } = useSuspenseQuery( siteBySlugQuery( siteSlug ) );
	const { data: userSettings } = useSuspenseQuery( userSettingsQuery() );
	const { data: pluginStatus } = useSuspenseQuery( bigSkyPluginQuery( site.ID ) );
	const isMcpEnabled = getSiteLevelEnabled( userSettings || {}, site.ID );

	return (
		<PageLayout
			size="small"
			header={
				<PageHeader
					title={ __( 'AI agents' ) }
					description={ __( 'Manage the AI agents that work with this site.' ) }
				/>
			}
		>
			<SummaryButtonList>
				{ config.isEnabled( 'mcp-settings' ) ? (
					<RouterLinkSummaryButton
						to={ `/sites/${ siteSlug }/ai-agents/permissions` }
						title={ __( 'Permissions' ) }
						decoration={ <Icon icon={ tool } size={ 24 } /> }
						badges={ [
							{
								text: isMcpEnabled ? __( 'Enabled' ) : __( 'Disabled' ),
								intent: isMcpEnabled ? ( 'stable' as const ) : ( 'none' as const ),
							},
						] }
					/>
				) : null }
				{ config.isEnabled( 'mcp-settings' ) ? (
					<RouterLinkSummaryButton
						to={ `/sites/${ siteSlug }/ai-agents/connect` }
						title={ __( 'Connected agents' ) }
						decoration={ <Icon icon={ plugins } size={ 24 } /> }
					/>
				) : null }
				<RouterLinkSummaryButton
					to={ `/sites/${ siteSlug }/ai-agents/wordpress-agent` }
					title={ __( 'WordPress Agent' ) }
					decoration={ <BigSkyLogo.CentralLogo heartless size={ 24 } /> }
					badges={ [
						getWordPressAgentBadge(
							pluginStatus?.enabled ?? false,
							pluginStatus?.available ?? false
						),
					] }
				/>
			</SummaryButtonList>
		</PageLayout>
	);
}
