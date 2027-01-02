import { localizeUrl } from '@automattic/i18n-utils';
import { Button, Dropdown, MenuItem, NavigableMenu } from '@wordpress/components';
import { useDispatch } from '@wordpress/data';
import { __, sprintf } from '@wordpress/i18n';
import { Icon, chevronDown, copy } from '@wordpress/icons';
import { store as noticesStore } from '@wordpress/notices';
import { Stack } from '@wordpress/ui';
import { useId } from 'react';
import AgentLogo from '../../../account/mcp/components/agent-logo';
import {
	CLAUDE_CODE_COMMAND,
	CURSOR_PLUGIN_URL,
	MCP_SERVER_NAME,
	MCP_SERVER_URL,
	getConnectAgents,
} from '../../../account/mcp/utils/connect-agents';
import { Text } from '../../../components/text';
import { dashboardLink } from '../../../utils/link';

const logoOf = ( key: string ) => getConnectAgents().find( ( agent ) => agent.key === key )?.logo;

/** The tools pictured on the button. */
const TOGGLE_LOGOS = [ 'chatgpt', 'claude', 'cursor' ];

const COPILOT_LOGO_URL =
	'https://s0.wp.com/wp-content/a8c-plugins/ai-help/images/microsoft-copilot.png';

const VSCODE_COMMAND = `code --add-mcp '${ JSON.stringify( {
	name: MCP_SERVER_NAME,
	type: 'http',
	url: MCP_SERVER_URL,
} ) }'`;

type Tool = { key: string; name: string; description: string; logo?: string } & (
	{ href: string; text?: never } | { text: string; href?: never }
);

/**
 * The message an AI tool starts with: work on this site through the WordPress.com connector,
 * after connecting it if it isn't yet.
 */
function getPrompt( siteUrl: string ) {
	return sprintf(
		/* translators: 1: the site's address, 2: URL of the WordPress.com MCP server. */
		__(
			'Help me work on my WordPress.com site %1$s before I launch it. First ask me what I want to change. Use the WordPress.com connector (MCP) to make the changes for me, and ask before buying anything. If WordPress.com isn’t connected yet, help me connect it first: %2$s'
		),
		siteUrl,
		MCP_SERVER_URL
	);
}

/** Modeled on the support pages' "Choose your AI tool" menu. */
function getTools( prompt: string ): Tool[] {
	return [
		{
			key: 'chatgpt',
			name: 'ChatGPT',
			description: __( 'Starts a chat about your site' ),
			logo: logoOf( 'chatgpt' ),
			href: `https://chatgpt.com/?q=${ encodeURIComponent( prompt ) }`,
		},
		{
			key: 'copy',
			name: __( 'Copy instructions' ),
			description: __( 'Paste them into any AI tool' ),
			text: prompt,
		},
		{
			key: 'claude',
			name: 'Claude',
			description: __( 'Starts a chat about your site' ),
			logo: logoOf( 'claude' ),
			href: `https://claude.ai/new?q=${ encodeURIComponent( prompt ) }`,
		},
		{
			key: 'cursor',
			name: 'Cursor',
			description: __( 'Opens the setup page' ),
			logo: logoOf( 'cursor' ),
			href: CURSOR_PLUGIN_URL,
		},
		{
			key: 'vscode',
			name: 'VS Code',
			description: __( 'Copies a setup command' ),
			logo: logoOf( 'vscode' ),
			text: VSCODE_COMMAND,
		},
		{
			key: 'copilot',
			name: 'Microsoft Copilot',
			description: __( 'Opens the setup steps' ),
			logo: COPILOT_LOGO_URL,
			href: localizeUrl( 'https://wordpress.com/support/mcp/#other-mcp-clients' ),
		},
		{
			key: 'antigravity',
			name: 'Google Antigravity',
			description: __( 'Opens the setup page' ),
			logo: logoOf( 'antigravity' ),
			href: dashboardLink( '/me/preferences/mcp' ),
		},
		{
			key: 'claude-code',
			name: 'Claude Code',
			description: __( 'Copies a setup command' ),
			logo: logoOf( 'claude-code' ),
			text: CLAUDE_CODE_COMMAND,
		},
	];
}

/**
 * "Ask AI": starts a chat about the site in ChatGPT or Claude, helps connect other AI tools, or
 * copies the message for any of them.
 */
export default function AskAiButton( {
	siteUrl,
	onChoose,
}: {
	siteUrl: string;
	onChoose: ( tool: string ) => void;
} ) {
	const titleId = useId();
	const introId = useId();
	const { createErrorNotice, createSuccessNotice } = useDispatch( noticesStore );

	const copyText = async ( { key, text }: { key: string; text: string } ) => {
		try {
			await navigator.clipboard.writeText( text );
		} catch {
			createErrorNotice(
				key === 'copy'
					? __( 'Failed to copy the instructions.' )
					: __( 'Failed to copy the setup command.' ),
				{ type: 'snackbar' }
			);
			return;
		}
		createSuccessNotice(
			key === 'copy'
				? __( 'Copied the instructions. Paste them into your AI tool.' )
				: __( 'Copied the setup command. Paste it into your terminal.' ),
			{ type: 'snackbar' }
		);
	};

	const choose = ( tool: Tool ) => {
		onChoose( tool.key );
		if ( tool.text !== undefined ) {
			copyText( tool );
		}
	};

	return (
		<Dropdown
			popoverProps={ { placement: 'bottom-start', shift: true } }
			renderToggle={ ( { isOpen, onToggle } ) => (
				<Button
					__next40pxDefaultSize
					variant="secondary"
					icon={ chevronDown }
					iconPosition="right"
					aria-haspopup="true"
					aria-expanded={ isOpen }
					onClick={ onToggle }
				>
					<span className="preview-site-overview__ask-ai-logos" aria-hidden="true">
						{ TOGGLE_LOGOS.map( ( key ) => (
							<img key={ key } src={ logoOf( key ) } alt="" />
						) ) }
					</span>
					{ __( 'Ask AI' ) }
				</Button>
			) }
			renderContent={ ( { onClose } ) => (
				<div className="preview-site-overview__ask-ai">
					<Stack direction="column" className="preview-site-overview__ask-ai-intro">
						<Text id={ titleId } variant="heading-md">
							{ __( 'Choose your AI tool' ) }
						</Text>
						<Text id={ introId } tone="muted">
							{ __(
								'We copy a short starter message. Your AI tool asks what you want to do, then does the steps for you.'
							) }
						</Text>
					</Stack>
					<NavigableMenu
						className="preview-site-overview__ask-ai-menu"
						role="menu"
						orientation="both"
						aria-labelledby={ titleId }
						aria-describedby={ introId }
					>
						{ getTools( getPrompt( siteUrl ) ).map( ( tool ) => (
							<MenuItem
								key={ tool.key }
								{ ...( tool.href !== undefined && {
									href: tool.href,
									target: '_blank',
									rel: 'noopener noreferrer',
								} ) }
								onClick={ () => {
									choose( tool );
									onClose();
								} }
							>
								{ tool.logo ? (
									<AgentLogo agent={ { name: tool.name, logo: tool.logo } } />
								) : (
									<span className="mcp-agent-logo" aria-hidden="true">
										<Icon icon={ copy } size={ 20 } />
									</span>
								) }
								<span className="preview-site-overview__ask-ai-tool">
									<Text variant="heading-md">{ tool.name }</Text>
									<Text tone="muted">{ tool.description }</Text>
								</span>
							</MenuItem>
						) ) }
					</NavigableMenu>
				</div>
			) }
		/>
	);
}
