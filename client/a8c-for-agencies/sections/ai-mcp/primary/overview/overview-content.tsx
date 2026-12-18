import { __experimentalText as Text, __experimentalVStack as VStack } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { useCallback } from 'react';
import {
	A4A_AI_MCP_READ_TOOLS_LINK,
	A4A_AI_MCP_CONNECT_LINK,
	A4A_AI_MCP_STARTER_PROMPTS_LINK,
	A4A_AI_MCP_WRITE_TOOLS_LINK,
} from 'calypso/a8c-for-agencies/components/sidebar-menu/lib/constants';
import useFetchMcpSettings from 'calypso/a8c-for-agencies/data/mcp-ai/use-fetch-mcp-settings';
import useSaveMcpSettings from 'calypso/a8c-for-agencies/data/mcp-ai/use-save-mcp-settings';
import McpOverview from 'calypso/dashboard/agency/mcp/components/overview-content';
import { useRecordMcpTracksEvent } from '../../use-record-mcp-tracks-event';
import type { McpSettingsUpdate } from 'calypso/a8c-for-agencies/data/mcp-ai/types';

export default function AiMcpOverviewContent() {
	const { data: settings, isLoading } = useFetchMcpSettings();
	const saveSettings = useSaveMcpSettings();

	const recordTracks = useRecordMcpTracksEvent();

	const onSave = useCallback(
		( update: McpSettingsUpdate ) => saveSettings.mutate( update ),
		[ saveSettings ]
	);

	return (
		<VStack spacing={ 6 }>
			<Text size={ 15 }>
				{ __(
					'Control how AI assistants interact with your Automattic for Agencies account and sites.'
				) }
			</Text>
			<McpOverview
				settings={ settings }
				isLoading={ isLoading }
				isSaving={ saveSettings.isPending }
				onSave={ onSave }
				recordTracksEvent={ recordTracks }
				readToolsPath={ A4A_AI_MCP_READ_TOOLS_LINK }
				writeToolsPath={ A4A_AI_MCP_WRITE_TOOLS_LINK }
				connectPath={ A4A_AI_MCP_CONNECT_LINK }
				promptsPath={ A4A_AI_MCP_STARTER_PROMPTS_LINK }
			/>
		</VStack>
	);
}
