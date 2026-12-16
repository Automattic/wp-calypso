import { __ } from '@wordpress/i18n';
import McpTools from '../../../../../agency/resources/mcp/tools-content';
import { useMcpSettings } from '../../../../../agency/resources/mcp/use-mcp-settings';
import { useRecordMcpTracksEvent } from '../../../../../agency/resources/mcp/use-record-mcp-tracks-event';
import Breadcrumbs from '../../../../../app/breadcrumbs';
import { PageHeader } from '../../../../../components/page-header';
import PageLayout from '../../../../../components/page-layout';

export default function AgencyAIWriteScreen() {
	const recordTracksEvent = useRecordMcpTracksEvent();
	const { settings, isSaving, save } = useMcpSettings();

	return (
		<PageLayout
			size="small"
			header={
				<PageHeader
					prefix={ <Breadcrumbs length={ 2 } /> }
					title={ __( 'Write' ) }
					description={ __(
						'Control which actions your external AI assistant can take on your behalf.'
					) }
				/>
			}
		>
			<McpTools
				toolType="write"
				settings={ settings }
				isSaving={ isSaving }
				onSave={ save }
				recordTracksEvent={ recordTracksEvent }
			/>
		</PageLayout>
	);
}
