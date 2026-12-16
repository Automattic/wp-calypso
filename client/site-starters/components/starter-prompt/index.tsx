import { localizeUrl, useLocale } from '@automattic/i18n-utils';
import { Button, ExternalLink, Modal, VisuallyHidden } from '@wordpress/components';
import { useCopyToClipboard } from '@wordpress/compose';
import { useEffect, useLayoutEffect, useRef, useState } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import { check, close, copy } from '@wordpress/icons';
import clsx from 'clsx';
import { useRecordSiteStartersEvent } from 'calypso/site-starters/hooks/use-record-site-starters-event';

import './style.scss';

const COPIED_DURATION_MS = 2000;

// The same logos as the AI tools on the MCP settings page.
const LOGO_BASE_URL = 'https://s2.wp.com/wp-content/themes/a8c/jetpack-2026/assets/home/agents/';

// ChatGPT sends a `q` message as soon as the page loads. Claude types it in for the user to send.
const AI_TOOLS = [
	{
		key: 'chatgpt',
		name: 'ChatGPT',
		logo: LOGO_BASE_URL + 'chatgpt.svg',
		getUrl: ( prompt: string ) => `https://chatgpt.com/?q=${ encodeURIComponent( prompt ) }`,
	},
	{
		key: 'claude',
		name: 'Claude',
		logo: LOGO_BASE_URL + 'claude.svg',
		getUrl: ( prompt: string ) => `https://claude.ai/new?q=${ encodeURIComponent( prompt ) }`,
	},
];

type PromptModalProps = {
	prompt: string;
	isCopied: boolean;
	justCopied: boolean;
	copyRef: React.Ref< HTMLButtonElement >;
	onClose: () => void;
};

/**
 * What to do with the copied prompt: open it in an agent, or paste it into another one.
 */
function PromptModal( { prompt, isCopied, justCopied, copyRef, onClose }: PromptModalProps ) {
	const recordSiteStartersEvent = useRecordSiteStartersEvent();
	const getCopyLabel = () => {
		if ( justCopied ) {
			return __( 'Copied' );
		}
		return isCopied ? __( 'Copy again' ) : __( 'Copy prompt' );
	};
	const locale = useLocale();
	// The prompt fades out at the bottom while there's more of it to scroll to.
	const promptRef = useRef< HTMLParagraphElement >( null );
	const [ hasMoreBelow, setHasMoreBelow ] = useState( false );
	const updateHasMoreBelow = () => {
		const element = promptRef.current;
		if ( element ) {
			setHasMoreBelow( element.scrollTop + element.clientHeight < element.scrollHeight - 1 );
		}
	};
	useLayoutEffect( updateHasMoreBelow, [ prompt ] );

	return (
		<Modal
			className="site-starter-prompt-modal"
			overlayClassName="site-starter-prompt-modal__overlay"
			__experimentalHideHeader
			contentLabel={ __( 'Build with your agent' ) }
			onRequestClose={ onClose }
		>
			<div className="site-starter-prompt-modal__header">
				<h2>{ __( 'Build with your agent' ) }</h2>
				<Button
					className="site-starter-prompt-modal__close"
					size="compact"
					icon={ close }
					label={ __( 'Close' ) }
					onClick={ onClose }
				/>
			</div>

			<div
				className="site-starter-prompt-modal__copied"
				onKeyDownCapture={ ( event ) => {
					if ( event.key === 'Escape' ) {
						event.stopPropagation();
						onClose();
					}
				} }
			>
				<div className="site-starter-prompt-modal__copied-bar">
					<p className="site-starter-prompt-modal__status" role="status">
						{ isCopied && (
							// A stroke, so it can draw itself in.
							<svg
								className="site-starter-prompt-modal__check"
								viewBox="0 0 24 24"
								width={ 20 }
								height={ 20 }
								aria-hidden="true"
							>
								<path d="M5 12.5l4.5 4.5L19 7" pathLength={ 1 } />
							</svg>
						) }
						<span className="site-starter-prompt-modal__status-text">
							{ isCopied ? __( 'Prompt copied' ) : __( 'Copy your prompt' ) }
						</span>
					</p>
					<div className="site-starter-prompt-modal__links">
						<Button
							ref={ copyRef }
							className="site-starter-prompt-modal__copy"
							size="compact"
							icon={ justCopied ? check : copy }
							label={ getCopyLabel() }
							showTooltip
						/>
					</div>
				</div>
				<p
					ref={ promptRef }
					className={ clsx( 'site-starter-prompt-modal__prompt', {
						'has-more-below': hasMoreBelow,
					} ) }
					onScroll={ updateHasMoreBelow }
					// It scrolls, so it takes focus: the keyboard can scroll it too.
					// eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
					tabIndex={ 0 }
					aria-label={ __( 'Prompt' ) }
				>
					{ prompt }
				</p>
			</div>

			<p className="site-starter-prompt-modal__intro">
				{ __(
					'Paste this prompt into your AI app to build a site like this one on WordPress.com. Your agent will ask about you and your business.'
				) }
			</p>

			<section className="site-starter-prompt-modal__agents">
				<div className="site-starter-prompt-modal__tools">
					{ AI_TOOLS.map( ( tool ) => (
						<Button
							__next40pxDefaultSize
							key={ tool.key }
							className="site-starter-prompt-modal__tool"
							variant="secondary"
							href={ tool.getUrl( prompt ) }
							target="_blank"
							rel="noopener noreferrer"
							onClick={ () =>
								recordSiteStartersEvent( 'calypso_site_starters_prompt_open', {
									tool: tool.key,
								} )
							}
						>
							<img src={ tool.logo } alt="" width={ 20 } height={ 20 } />
							{ sprintf(
								/* translators: %s: an AI tool's name, ChatGPT or Claude. */
								__( 'Open in %s' ),
								tool.name
							) }
							{ /* The same arrow ExternalLink uses, as the setup guide link below. */ }
							<span className="site-starter-prompt-modal__external" aria-hidden="true">
								&#8599;
							</span>
							<VisuallyHidden>
								{
									/* translators: accessibility text */
									__( '(opens in a new tab)' )
								}
							</VisuallyHidden>
						</Button>
					) ) }
				</div>
			</section>

			<p className="site-starter-prompt-modal__footer">
				<ExternalLink href={ localizeUrl( 'https://wordpress.com/support/mcp/', locale ) }>
					{ __( 'Connect any AI to WordPress.com' ) }
				</ExternalLink>
			</p>
		</Modal>
	);
}

/**
 * For people who build with their own AI: copies the starter's prompt and shows where to take it.
 */
export function StarterPrompt( { prompt, className }: { prompt: string; className?: string } ) {
	const recordSiteStartersEvent = useRecordSiteStartersEvent();
	const [ isOpen, setIsOpen ] = useState( false );
	const [ isCopied, setIsCopied ] = useState( false );
	// Copy again says "Copied" for a moment, so a second copy shows it worked too.
	const [ justCopied, setJustCopied ] = useState( false );

	useEffect( () => {
		if ( justCopied ) {
			const timeout = setTimeout( () => setJustCopied( false ), COPIED_DURATION_MS );
			return () => clearTimeout( timeout );
		}
	}, [ justCopied ] );

	const onCopied = () => {
		setIsCopied( true );
		recordSiteStartersEvent( 'calypso_site_starters_prompt_copy' );
	};
	// The button copies the prompt as it opens the modal, so step one is already done.
	const buttonCopyRef = useCopyToClipboard< HTMLButtonElement >( prompt, onCopied );
	const modalCopyRef = useCopyToClipboard< HTMLButtonElement >( prompt, () => {
		onCopied();
		setJustCopied( true );
	} );

	if ( ! prompt ) {
		return null;
	}

	return (
		<>
			<Button
				__next40pxDefaultSize
				ref={ buttonCopyRef }
				className={ clsx( 'site-starter-prompt', className ) }
				variant="secondary"
				onClick={ () => {
					setIsOpen( true );
					recordSiteStartersEvent( 'calypso_site_starters_prompt_modal_open' );
				} }
			>
				<span className="site-starter-prompt__logos" aria-hidden="true">
					{ AI_TOOLS.map( ( tool ) => (
						<img key={ tool.key } src={ tool.logo } alt="" width={ 20 } height={ 20 } />
					) ) }
				</span>
				{ __( 'Ask your AI' ) }
			</Button>

			{ isOpen && (
				<PromptModal
					prompt={ prompt }
					isCopied={ isCopied }
					justCopied={ justCopied }
					copyRef={ modalCopyRef }
					onClose={ () => setIsOpen( false ) }
				/>
			) }
		</>
	);
}
