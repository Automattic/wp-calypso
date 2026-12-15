import { localizeUrl, useLocale } from '@automattic/i18n-utils';
import { Button, Modal } from '@wordpress/components';
import { useCopyToClipboard } from '@wordpress/compose';
import { createInterpolateElement, useEffect, useId, useState } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { check, close } from '@wordpress/icons';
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
	const [ isPromptShown, setIsPromptShown ] = useState( false );
	const promptId = useId();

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

			<ol className="site-starter-prompt-modal__steps">
				<li className="site-starter-prompt-modal__step">
					<span
						className={ clsx( 'site-starter-prompt-modal__marker', { 'is-done': isCopied } ) }
						aria-hidden="true"
					>
						{ isCopied ? <span className="site-starter-prompt-modal__check">{ check }</span> : '1' }
					</span>
					<div className="site-starter-prompt-modal__step-body">
						<h3>{ isCopied ? __( 'Prompt copied' ) : __( 'Copy your prompt' ) }</h3>
						<div className="site-starter-prompt-modal__links">
							<Button ref={ copyRef } variant="link">
								{ getCopyLabel() }
							</Button>
							<Button
								variant="link"
								aria-expanded={ isPromptShown }
								aria-controls={ promptId }
								onClick={ () => setIsPromptShown( ! isPromptShown ) }
							>
								{ isPromptShown ? __( 'Hide prompt' ) : __( 'View prompt' ) }
							</Button>
						</div>
						{ isPromptShown && (
							<p
								id={ promptId }
								className="site-starter-prompt-modal__prompt"
								// It scrolls, so it takes focus: the keyboard can scroll it too.
								// eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
								tabIndex={ 0 }
								aria-label={ __( 'Prompt' ) }
							>
								{ prompt }
							</p>
						) }
					</div>
				</li>

				<li className="site-starter-prompt-modal__step">
					<span className="site-starter-prompt-modal__marker" aria-hidden="true">
						2
					</span>
					<div className="site-starter-prompt-modal__step-body">
						<h3>{ __( 'Continue with your agent' ) }</h3>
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
									{ tool.name }
								</Button>
							) ) }
						</div>
						<p className="site-starter-prompt-modal__note">
							{ __(
								'Each link includes your prompt. ChatGPT may send it right away. If you use another app, paste your prompt there.'
							) }
						</p>
					</div>
				</li>
			</ol>

			<p className="site-starter-prompt-modal__footer">
				{ createInterpolateElement(
					__(
						'Your agent can help you connect WordPress.com. You can also use our <a>setup guide</a>.'
					),
					{
						a: (
							<a
								href={ localizeUrl( 'https://wordpress.com/support/mcp/', locale ) }
								target="_blank"
								rel="noopener noreferrer"
							/>
						),
					}
				) }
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
