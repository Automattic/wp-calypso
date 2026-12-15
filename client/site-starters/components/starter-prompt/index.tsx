import { Button, Dropdown, MenuGroup, MenuItem, NavigableMenu } from '@wordpress/components';
import { useCopyToClipboard } from '@wordpress/compose';
import { useEffect, useState } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import { check, chevronDown, copy } from '@wordpress/icons';
import clsx from 'clsx';
import { useRecordSiteStartersEvent } from 'calypso/site-starters/hooks/use-record-site-starters-event';

import './style.scss';

const COPIED_DURATION_MS = 2000;

// The same logos as the AI tools on the MCP settings page.
const LOGO_BASE_URL = 'https://s2.wp.com/wp-content/themes/a8c/jetpack-2026/assets/home/agents/';

// ChatGPT sends a `q` message as soon as the page loads. Claude types it in for the user to send.
const AI_TOOLS = [
	{
		key: 'claude',
		name: 'Claude',
		logo: LOGO_BASE_URL + 'claude.svg',
		getUrl: ( prompt: string ) => `https://claude.ai/new?q=${ encodeURIComponent( prompt ) }`,
	},
	{
		key: 'chatgpt',
		name: 'ChatGPT',
		logo: LOGO_BASE_URL + 'chatgpt.svg',
		getUrl: ( prompt: string ) => `https://chatgpt.com/?q=${ encodeURIComponent( prompt ) }`,
	},
];

/**
 * The starter's prompt, for people who build with their own AI: a button that opens it in one,
 * or copies it.
 */
export function StarterPrompt( { prompt, className }: { prompt: string; className?: string } ) {
	const recordSiteStartersEvent = useRecordSiteStartersEvent();
	const [ isCopied, setIsCopied ] = useState( false );

	const copyRef = useCopyToClipboard< HTMLButtonElement >( prompt, () => {
		setIsCopied( true );
		recordSiteStartersEvent( 'calypso_site_starters_prompt_copy' );
	} );

	useEffect( () => {
		if ( isCopied ) {
			const timeout = setTimeout( () => setIsCopied( false ), COPIED_DURATION_MS );
			return () => clearTimeout( timeout );
		}
	}, [ isCopied ] );

	if ( ! prompt ) {
		return null;
	}

	return (
		<Dropdown
			className={ clsx( 'site-starter-prompt', className ) }
			contentClassName="site-starter-prompt__popover"
			popoverProps={ { placement: 'bottom', resize: true } }
			renderToggle={ ( { isOpen, onToggle } ) => (
				<Button
					__next40pxDefaultSize
					className="site-starter-prompt__toggle"
					variant="secondary"
					icon={ chevronDown }
					iconPosition="right"
					aria-haspopup="menu"
					aria-expanded={ isOpen }
					onClick={ onToggle }
				>
					{ __( 'Ask your AI to build it' ) }
				</Button>
			) }
			renderContent={ ( { onClose } ) => (
				<NavigableMenu aria-label={ __( 'Ask your AI to build it' ) }>
					<MenuGroup>
						{ AI_TOOLS.map( ( tool ) => (
							<MenuItem
								key={ tool.key }
								icon={ <img src={ tool.logo } alt="" width={ 20 } height={ 20 } /> }
								iconPosition="left"
								onClick={ () => {
									window.open( tool.getUrl( prompt ), '_blank', 'noopener,noreferrer' );
									recordSiteStartersEvent( 'calypso_site_starters_prompt_open', {
										tool: tool.key,
									} );
									onClose();
								} }
							>
								{ sprintf(
									/* translators: %s: an AI tool's name, ChatGPT or Claude. */
									__( 'Open in %s' ),
									tool.name
								) }
							</MenuItem>
						) ) }
						<MenuItem ref={ copyRef } icon={ isCopied ? check : copy } iconPosition="left">
							{ isCopied ? __( 'Copied' ) : __( 'Copy the prompt' ) }
						</MenuItem>
					</MenuGroup>
				</NavigableMenu>
			) }
		/>
	);
}
