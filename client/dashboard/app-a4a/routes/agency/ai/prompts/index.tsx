import { __ } from '@wordpress/i18n';
import McpStarterPrompts from '../../../../../agency/resources/mcp/starter-prompts-content';
import { useRecordMcpTracksEvent } from '../../../../../agency/resources/mcp/use-record-mcp-tracks-event';
import Breadcrumbs from '../../../../../app/breadcrumbs';
import { PageHeader } from '../../../../../components/page-header';
import PageLayout from '../../../../../components/page-layout';

export default function McpStarterPromptsScreen() {
	const recordTracksEvent = useRecordMcpTracksEvent();

	return (
		<PageLayout
			size="small"
			header={
				<PageHeader
					prefix={ <Breadcrumbs length={ 2 } /> }
					title={ __( 'Starter prompts' ) }
					description={ __(
						'Copy a prompt into your connected assistant to get going. Edit freely — these are starting points, not scripts.'
					) }
				/>
			}
		>
			<McpStarterPrompts recordTracksEvent={ recordTracksEvent } />
		</PageLayout>
	);
}
