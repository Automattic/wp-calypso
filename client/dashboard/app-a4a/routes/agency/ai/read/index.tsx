import { __ } from '@wordpress/i18n';
import McpTools from '../../../../../agency/mcp/components/tools-content';
import { useMcpSettings } from '../../../../../agency/mcp/hooks/use-mcp-settings';
import { useRecordMcpTracksEvent } from '../../../../../agency/mcp/hooks/use-record-mcp-tracks-event';
import Breadcrumbs from '../../../../../app/breadcrumbs';
import { PageHeader } from '../../../../../components/page-header';
import PageLayout from '../../../../../components/page-layout';

export default function AgencyAIReadScreen() {
	const recordTracksEvent = useRecordMcpTracksEvent();
	const { settings, isSaving, save } = useMcpSettings();

	return (
		<PageLayout
			size="small"
			header={
				<PageHeader
					prefix={ <Breadcrumbs length={ 2 } /> }
					title={ __( 'Read' ) }
					description={ __(
						'Control which AI tools are available to your external AI assistant.'
					) }
				/>
			}
		>
			<McpTools
				toolType="read"
				settings={ settings }
				isSaving={ isSaving }
				onSave={ save }
				recordTracksEvent={ recordTracksEvent }
			/>
		</PageLayout>
	);
}
