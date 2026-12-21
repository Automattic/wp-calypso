import { Button, Dropdown, MenuGroup, MenuItem, NavigableMenu } from '@wordpress/components';
import { useDispatch } from '@wordpress/data';
import { __, sprintf } from '@wordpress/i18n';
import { chevronDown, copy } from '@wordpress/icons';
import { store as noticesStore } from '@wordpress/notices';
import { MCP_SERVER_URL, getConnectAgents } from '../../../account/mcp/utils/connect-agents';

const logoOf = ( key: string ) => getConnectAgents().find( ( agent ) => agent.key === key )?.logo;

/** The tools pictured on the button. */
const TOGGLE_LOGOS = [ 'chatgpt', 'claude', 'cursor' ];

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
			popoverProps={ { placement: 'bottom-start' } }
			contentClassName="components-dropdown-menu__popover"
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
				<NavigableMenu className="components-dropdown-menu__menu" role="menu">
					<MenuGroup>
						{ chats.map( ( chat ) => (
							<MenuItem key={ chat.key } onClick={ () => openChat( chat.key, chat.href, onClose ) }>
								{ chat.name }
							</MenuItem>
						) ) }
					</MenuGroup>
					<MenuGroup>
						<MenuItem
							icon={ copy }
							iconPosition="left"
							info={ __( 'Paste them into any other AI tool.' ) }
							onClick={ () => copyInstructions( onClose ) }
						>
							{ __( 'Copy instructions' ) }
						</MenuItem>
					</MenuGroup>
				</NavigableMenu>
			) }
		/>
	);
}
