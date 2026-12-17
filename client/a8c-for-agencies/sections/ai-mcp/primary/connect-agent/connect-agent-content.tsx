import { __experimentalText as Text, __experimentalVStack as VStack } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import McpConnectAgent from 'calypso/dashboard/agency/mcp/components/connect-agent-content';
import { useRecordMcpTracksEvent } from '../../use-record-mcp-tracks-event';

export default function AiMcpConnectAgentContent() {
	const recordTracks = useRecordMcpTracksEvent();

	return (
		<VStack spacing={ 6 }>
			<Text size={ 15 }>
				{ __(
					'Get instructions for connecting your external AI assistant to your Automattic for Agencies account via MCP.'
				) }
			</Text>
			<McpConnectAgent recordTracksEvent={ recordTracks } />
		</VStack>
	);
}
