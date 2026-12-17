import { userSettingsQuery } from '@automattic/api-queries';
import { useSuspenseQuery } from '@tanstack/react-query';
import { __ } from '@wordpress/i18n';
import { getEnabledSiteIds } from '../../../../../../me/mcp/utils';
import McpConnectCard from '../../../../../account/mcp/components/mcp-connect-card';
import { useMcpAccountAccess } from '../../../../../account/mcp/hooks/use-mcp-account-access';
import Breadcrumbs from '../../../../../app/breadcrumbs';
import { PageHeader } from '../../../../../components/page-header';
import PageLayout from '../../../../../components/page-layout';

export default function AgentsConnectScreen() {
	const { data: userSettings } = useSuspenseQuery( userSettingsQuery() );
	const { mcpEnabled, setMcpEnabled, isSaving } = useMcpAccountAccess();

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
				mcpEnabled={ mcpEnabled }
				addedSiteCount={ getEnabledSiteIds( userSettings || {} ).length }
				onTurnOn={ () => setMcpEnabled( true, 'connect_notice' ) }
				isTurningOn={ isSaving }
			/>
		</PageLayout>
	);
}
