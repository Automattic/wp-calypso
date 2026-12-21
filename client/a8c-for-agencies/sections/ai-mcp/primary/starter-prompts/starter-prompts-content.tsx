import { __experimentalText as Text, __experimentalVStack as VStack } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import McpStarterPrompts from 'calypso/dashboard/agency/mcp/components/starter-prompts-content';
import { useRecordMcpTracksEvent } from '../../use-record-mcp-tracks-event';

export default function AiMcpStarterPromptsContent() {
	const recordTracks = useRecordMcpTracksEvent();

	return (
		<VStack spacing={ 6 }>
			<Text size={ 15 }>
				{ __(
					'Copy a prompt into your connected assistant to get going. Edit freely — these are starting points, not scripts.'
				) }
			</Text>
			<McpStarterPrompts recordTracksEvent={ recordTracks } />
		</VStack>
	);
}
