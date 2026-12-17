import { __experimentalText as Text, __experimentalVStack as VStack } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { useCallback } from 'react';
import useFetchMcpSettings from 'calypso/a8c-for-agencies/data/mcp-ai/use-fetch-mcp-settings';
import useSaveMcpSettings from 'calypso/a8c-for-agencies/data/mcp-ai/use-save-mcp-settings';
import McpTools from 'calypso/dashboard/agency/mcp/components/tools-content';
import { useRecordMcpTracksEvent } from '../../use-record-mcp-tracks-event';
import type { McpSettingsUpdate } from 'calypso/a8c-for-agencies/data/mcp-ai/types';

export default function AiMcpWriteToolsContent() {
	const { data: settings } = useFetchMcpSettings();
	const saveSettings = useSaveMcpSettings();
	const { isPending: isSaving } = saveSettings;

	const recordTracks = useRecordMcpTracksEvent();

	const onSave = useCallback(
		( update: McpSettingsUpdate ) => saveSettings.mutate( update ),
		[ saveSettings ]
	);

	return (
		<VStack spacing={ 6 }>
			<Text size={ 15 }>
				{ __( 'Control which actions your external AI assistant can take on your behalf.' ) }
			</Text>
			<McpTools
				toolType="write"
				settings={ settings }
				isSaving={ isSaving }
				onSave={ onSave }
				recordTracksEvent={ recordTracks }
			/>
		</VStack>
	);
}
