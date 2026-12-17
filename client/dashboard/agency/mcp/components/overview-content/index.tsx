import { Icon, ToggleControl } from '@wordpress/components';
import { __, sprintf } from '@wordpress/i18n';
import { connection, listView, pencil, seen } from '@wordpress/icons';
import { Stack } from '@wordpress/ui';
import { Card, CardBody, CardDivider } from '../../../../components/card';
import { SectionHeader } from '../../../../components/section-header';
import SummaryButton from '../../../../components/summary-button';
import { getAbilitiesForToolType } from '../../utils';
import type { RecordTracksEvent } from '../../types';
import type { McpAvailableAbility, McpSettings, McpSettingsUpdate } from '@automattic/api-core';
import type { MouseEvent } from 'react';

const MCP_READ_TOOLS_PATH = '/agency/ai/read';
const MCP_WRITE_TOOLS_PATH = '/agency/ai/write';
const MCP_CONNECT_PATH = '/agency/ai/connect';
const MCP_PROMPTS_PATH = '/agency/ai/prompts';

function getToolsBadge( abilities: McpAvailableAbility[] ) {
	if ( abilities.length === 0 ) {
		return { text: __( 'No tools available' ), intent: 'draft' as const };
	}

	const enabledCount = abilities.filter( ( ability ) => ability.enabled ).length;

	if ( enabledCount === abilities.length ) {
		return { text: __( 'All enabled' ), intent: 'stable' as const };
	}

	if ( enabledCount === 0 ) {
		return { text: __( 'None enabled' ), intent: 'draft' as const };
	}

	return {
		/* translators: %1$d is the number of enabled tools, %2$d is the total number of tools */
		text: sprintf( __( '%1$d of %2$d enabled' ), enabledCount, abilities.length ),
		intent: 'informational' as const,
	};
}

interface McpOverviewProps {
	settings: McpSettings | undefined;
	isLoading?: boolean;
	isSaving?: boolean;
	onSave: ( update: McpSettingsUpdate ) => void;
	recordTracksEvent?: RecordTracksEvent;
	readToolsPath?: string;
	writeToolsPath?: string;
	connectPath?: string;
	promptsPath?: string;
	onNavigate?: ( path: string ) => void;
}

export default function McpOverview( {
	settings,
	isLoading,
	isSaving,
	onSave,
	recordTracksEvent = () => {},
	readToolsPath = MCP_READ_TOOLS_PATH,
	writeToolsPath = MCP_WRITE_TOOLS_PATH,
	connectPath = MCP_CONNECT_PATH,
	promptsPath = MCP_PROMPTS_PATH,
	onNavigate,
}: McpOverviewProps ) {
	const handleNavClick =
		( path: string, eventName: string ) => ( event: MouseEvent< HTMLElement > ) => {
			recordTracksEvent( eventName );
			if ( onNavigate ) {
				event.preventDefault();
				onNavigate( path );
			}
		};

	const availableAbilities = settings?.available_abilities ?? [];
	const readAbilities = getAbilitiesForToolType( availableAbilities, 'read' );
	const writeAbilities = getAbilitiesForToolType( availableAbilities, 'write' );
	const mcpEnabled = !! settings?.enabled;

	const onMainToggle = ( next: boolean ) => {
		recordTracksEvent( 'calypso_a4a_ai_mcp_enable_toggled', { enabled: next } );
		onSave( { enabled: next } );
	};

	return (
		<Stack direction="column" gap="lg">
			<Card>
				<CardBody>
					<Stack direction="column" gap="lg">
						<SectionHeader
							level={ 3 }
							title={ __( 'External AI agent access' ) }
							description={ __(
								'Allow external AI agents to access your Automattic for Agencies account and sites via MCP.'
							) }
						/>
						<ToggleControl
							__nextHasNoMarginBottom
							checked={ mcpEnabled }
							disabled={ isLoading || isSaving }
							label={ __( 'Enable MCP access' ) }
							onChange={ onMainToggle }
						/>
					</Stack>
				</CardBody>

				{ mcpEnabled && (
					<>
						<CardDivider style={ { borderColor: 'var(--color-border-subtle)' } } />
						<SummaryButton
							density="medium"
							title={ __( 'Read' ) }
							decoration={ <Icon icon={ seen } size={ 24 } /> }
							badges={ [ getToolsBadge( readAbilities ) ] }
							href={ readToolsPath }
							onClick={ handleNavClick(
								readToolsPath,
								'calypso_a4a_ai_mcp_available_tools_click'
							) }
						/>
						<SummaryButton
							density="medium"
							title={ __( 'Write' ) }
							decoration={ <Icon icon={ pencil } size={ 24 } /> }
							badges={ [ getToolsBadge( writeAbilities ) ] }
							href={ writeToolsPath }
							onClick={ handleNavClick( writeToolsPath, 'calypso_a4a_ai_mcp_write_tools_click' ) }
						/>
					</>
				) }
			</Card>

			{ mcpEnabled && (
				<>
					<SummaryButton
						title={ __( 'Connect external AI assistant' ) }
						description={ __( 'Get instructions for connecting your external AI assistant.' ) }
						decoration={ <Icon icon={ connection } size={ 24 } /> }
						href={ connectPath }
						onClick={ handleNavClick( connectPath, 'calypso_a4a_ai_mcp_connect_click' ) }
					/>

					<SummaryButton
						title={ __( 'Starter prompts' ) }
						description={ __( 'Ready-made prompts to copy into your connected assistant.' ) }
						decoration={ <Icon icon={ listView } size={ 24 } /> }
						href={ promptsPath }
						onClick={ handleNavClick( promptsPath, 'calypso_a4a_ai_mcp_starter_prompts_click' ) }
					/>
				</>
			) }
		</Stack>
	);
}
