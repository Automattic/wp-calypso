import { useNavigate } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import McpOverview from '../../../../agency/resources/mcp/overview-content';
import { useMcpSettings } from '../../../../agency/resources/mcp/use-mcp-settings';
import { useRecordMcpTracksEvent } from '../../../../agency/resources/mcp/use-record-mcp-tracks-event';
import { PageHeader } from '../../../../components/page-header';
import PageLayout from '../../../../components/page-layout';

export default function AgencyAIScreen() {
	const recordTracksEvent = useRecordMcpTracksEvent();
	const navigate = useNavigate();
	const { settings, isLoading, isSaving, save } = useMcpSettings();

	return (
		<PageLayout
			size="small"
			header={
				<PageHeader
					title={ __( 'AI and MCP' ) }
					description={ __(
						'Control how AI assistants interact with your Automattic for Agencies account and sites.'
					) }
				/>
			}
		>
			<McpOverview
				settings={ settings }
				isLoading={ isLoading }
				isSaving={ isSaving }
				onSave={ save }
				recordTracksEvent={ recordTracksEvent }
				onNavigate={ ( path ) =>
					navigate( { to: path as '/agency/ai/read' | '/agency/ai/write' } )
				}
			/>
		</PageLayout>
	);
}
