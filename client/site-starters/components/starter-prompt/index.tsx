import { Button } from '@wordpress/components';
import { useCopyToClipboard } from '@wordpress/compose';
import { useEffect, useId, useState } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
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
 * The starter's prompt, for people who build with their own AI: open it in one, or copy it.
 */
export function StarterPrompt( { prompt }: { prompt: string } ) {
	const recordSiteStartersEvent = useRecordSiteStartersEvent();
	const [ isExpanded, setIsExpanded ] = useState( false );
	const [ isCopied, setIsCopied ] = useState( false );
	const promptId = useId();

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
		<section className="site-starter-prompt" aria-labelledby={ `${ promptId }-heading` }>
			<div className="site-starter-prompt__header">
				<h2 id={ `${ promptId }-heading` }>{ __( 'Ask your AI to build it' ) }</h2>
				<div className="site-starter-prompt__actions">
					{ AI_TOOLS.map( ( tool ) => (
						<Button
							key={ tool.key }
							className="site-starter-prompt__tool"
							href={ tool.getUrl( prompt ) }
							target="_blank"
							rel="noopener noreferrer"
							label={ sprintf(
								/* translators: %s: an AI tool's name, ChatGPT or Claude. */
								__( 'Open in %s' ),
								tool.name
							) }
							showTooltip
							onClick={ () =>
								recordSiteStartersEvent( 'calypso_site_starters_prompt_open', { tool: tool.key } )
							}
						>
							<img src={ tool.logo } alt="" width={ 18 } height={ 18 } />
						</Button>
					) ) }
					<Button
						__next40pxDefaultSize
						ref={ copyRef }
						className="site-starter-prompt__copy"
						variant="secondary"
					>
						{ isCopied ? __( 'Copied' ) : __( 'Copy' ) }
					</Button>
				</div>
			</div>

			<p
				id={ promptId }
				className={
					isExpanded ? 'site-starter-prompt__text is-expanded' : 'site-starter-prompt__text'
				}
			>
				{ prompt }
			</p>

			<Button
				className="site-starter-prompt__toggle"
				variant="link"
				aria-expanded={ isExpanded }
				aria-controls={ promptId }
				onClick={ () => setIsExpanded( ! isExpanded ) }
			>
				{ isExpanded ? __( 'Show less' ) : __( 'Read all instructions' ) }
			</Button>
		</section>
	);
}
