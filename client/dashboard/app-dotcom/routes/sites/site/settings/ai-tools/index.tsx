import { siteBySlugQuery, bigSkyPluginQuery } from '@automattic/api-queries';
import config from '@automattic/calypso-config';
import { useSuspenseQuery } from '@tanstack/react-query';
import { __ } from '@wordpress/i18n';
import McpConnectCard from '../../../../../../account/mcp/components/mcp-connect-card';
import Breadcrumbs from '../../../../../../app/breadcrumbs';
import { PageHeader } from '../../../../../../components/page-header';
import PageLayout from '../../../../../../components/page-layout';
import SiteAgentPermissionsCard from '../../../../../../sites/ai-agents/components/site-agent-permissions-card';
import SiteWordPressAgentSettings, {
	getWordPressAgentDescription,
} from '../../../../../../sites/ai-agents/components/site-wordpress-agent-settings';
import { useSiteAgentPermissions } from '../../../../../../sites/ai-agents/hooks/use-site-agent-permissions';

export {
	getAgentEmailAddress,
	getAgentEmailVCard,
} from '../../../../../../utils/wordpress-agent-email';

export default function SiteSettingsAIToolsScreen( { siteSlug }: { siteSlug: string } ) {
	const { data: site } = useSuspenseQuery( siteBySlugQuery( siteSlug ) );
	const { data: pluginStatus } = useSuspenseQuery( bigSkyPluginQuery( site.ID ) );
	const permissions = useSiteAgentPermissions( site );
	const basePath = `/sites/${ siteSlug }/settings/ai-tools`;

	return (
		<PageLayout
			size="small"
			header={
				<PageHeader
					prefix={ <Breadcrumbs length={ 2 } /> }
					title={ __( 'AI tools' ) }
					description={ getWordPressAgentDescription( pluginStatus?.available ?? false ) }
				/>
			}
		>
			{ config.isEnabled( 'mcp-settings' ) && (
				<>
					<McpConnectCard
						siteSlug={ siteSlug }
						setupPath={ `${ basePath }/setup` }
						mcpEnabled={ permissions.isMcpEnabled }
						onTurnOn={ () => permissions.setMcpEnabled( true ) }
						isTurningOn={ permissions.isSaving }
					/>
					<SiteAgentPermissionsCard basePath={ basePath } permissions={ permissions } />
				</>
			) }
			<SiteWordPressAgentSettings site={ site } />
		</PageLayout>
	);
}
