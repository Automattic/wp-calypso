import { Button, Dropdown, Icon } from '@wordpress/components';
import { useDispatch } from '@wordpress/data';
import { __, sprintf } from '@wordpress/i18n';
import { chevronDown, copy } from '@wordpress/icons';
import { store as noticesStore } from '@wordpress/notices';
import { MCP_SERVER_URL, getConnectAgents } from '../../../account/mcp/utils/connect-agents';

/**
 * The message an AI tool starts with: work on this site through the WordPress.com connector,
 * after connecting it if it isn't yet. The same wording as the support pages' "Ask AI to do this".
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

const logoOf = ( key: string ) => getConnectAgents().find( ( agent ) => agent.key === key )?.logo;

/** Tools shown on the Copy instructions row: they take the instructions pasted in. */
const PASTE_TOOLS = [ 'grok-build', 'vscode' ];

/**
 * "Ask AI": opens ChatGPT or Claude with a message about the site, or copies that message to
 * paste into any other AI tool. Modeled on the support pages' "Ask AI to do this".
 */
export default function AskAiButton( {
	siteUrl,
	onChoose,
}: {
	siteUrl: string;
	onChoose: ( tool: string ) => void;
} ) {
	const { createSuccessNotice } = useDispatch( noticesStore );
	const prompt = getPrompt( siteUrl );
	const chats = [
		{ key: 'chatgpt', name: 'ChatGPT', href: 'https://chatgpt.com/?q=' },
		{ key: 'claude', name: 'Claude', href: 'https://claude.ai/new?q=' },
	];

	const openChat = ( key: string, href: string, onClose: () => void ) => {
		onChoose( key );
		window.open( href + encodeURIComponent( prompt ), '_blank', 'noopener,noreferrer' );
		onClose();
	};

	const copyInstructions = ( onClose: () => void ) => {
		onChoose( 'copy' );
		navigator.clipboard.writeText( prompt );
		createSuccessNotice( __( 'Copied the instructions. Paste them into your AI tool.' ), {
			type: 'snackbar',
		} );
		onClose();
	};

	return (
		<Dropdown
			popoverProps={ { placement: 'bottom-start', offset: 4 } }
			renderToggle={ ( { isOpen, onToggle } ) => (
				<Button
					__next40pxDefaultSize
					variant="secondary"
					className="preview-site-overview__ask-ai-toggle"
					icon={ chevronDown }
					iconPosition="right"
					aria-expanded={ isOpen }
					onClick={ onToggle }
				>
					<span className="preview-site-overview__ask-ai-logos" aria-hidden="true">
						{ [ 'chatgpt', 'claude', 'grok-build' ].map( ( key ) => (
							<img key={ key } src={ logoOf( key ) } alt="" />
						) ) }
					</span>
					{ __( 'Ask AI' ) }
				</Button>
			) }
			renderContent={ ( { onClose } ) => (
				<ul className="preview-site-overview__ask-ai-list">
					{ chats.map( ( chat ) => (
						<li key={ chat.key }>
							<button
								type="button"
								className="preview-site-overview__ask-ai-item"
								onClick={ () => openChat( chat.key, chat.href, onClose ) }
							>
								<img src={ logoOf( chat.key ) } alt="" />
								{ chat.name }
							</button>
						</li>
					) ) }
					<li className="preview-site-overview__ask-ai-divider" role="separator" />
					<li>
						<button
							type="button"
							className="preview-site-overview__ask-ai-item"
							onClick={ () => copyInstructions( onClose ) }
						>
							<Icon icon={ copy } size={ 20 } />
							{ __( 'Copy instructions' ) }
							<span className="preview-site-overview__ask-ai-paste-logos" aria-hidden="true">
								{ PASTE_TOOLS.map( ( key ) => (
									<img key={ key } src={ logoOf( key ) } alt="" />
								) ) }
							</span>
						</button>
					</li>
				</ul>
			) }
		/>
	);
}
