import { siteBySlugQuery } from '@automattic/api-queries';
import { useSuspenseQuery } from '@tanstack/react-query';
import { __ } from '@wordpress/i18n';
import McpConnectCard from '../../../../../../../account/mcp/components/mcp-connect-card';
import Breadcrumbs from '../../../../../../../app/breadcrumbs';
import { PageHeader } from '../../../../../../../components/page-header';
import PageLayout from '../../../../../../../components/page-layout';
import { useSiteAgentPermissions } from '../../../../../../../sites/ai-agents/hooks/use-site-agent-permissions';

export default function SiteAIAgentsConnectScreen( { siteSlug }: { siteSlug: string } ) {
	const { data: site } = useSuspenseQuery( siteBySlugQuery( siteSlug ) );
	const { isMcpEnabled, setMcpEnabled, isSaving } = useSiteAgentPermissions( site );

	return (
		<PageLayout
			size="small"
			header={
				<PageHeader
					title={ __( 'Connect an AI agent' ) }
					description={ __(
						'Add WordPress.com to your agent, then sign in to approve the connection.'
					) }
					prefix={ <Breadcrumbs length={ 2 } /> }
				/>
			}
		>
			<McpConnectCard
				siteSlug={ siteSlug }
				mcpEnabled={ isMcpEnabled }
				onTurnOn={ () => setMcpEnabled( true ) }
				isTurningOn={ isSaving }
			/>
		</PageLayout>
	);
}
