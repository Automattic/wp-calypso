import { localizeUrl, useLocale } from '@automattic/i18n-utils';
import { Button, ExternalLink, Modal, VisuallyHidden } from '@wordpress/components';
import { useEffect, useId, useRef, useState } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import { check, chevronDown, chevronUp, close, copy, Icon, info } from '@wordpress/icons';
import clsx from 'clsx';
import { getSupportedQuestions } from 'calypso/site-starters/components/starter-questions';
import { useRecordSiteStartersEvent } from 'calypso/site-starters/hooks/use-record-site-starters-event';
import type { SiteStarterQuestion } from '@automattic/api-core';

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

/**
 * The message the AI app starts with. It isn't translated, since it's written for the agent.
 */
export function getStarterPrompt( slug: string, questions: SiteStarterQuestion[] ): string {
	const labels = getSupportedQuestions( questions )
		.filter( ( { label } ) => label.trim() )
		.map( ( { label }, index ) => `${ index + 1 }. ${ label }` );

	const goal = labels.length
		? [
				'Then help me make it mine. These are the questions I need to answer:',
				labels.join( '\n' ),
			]
		: [ 'Then help me make it mine. Find out what the site is for and what I want to change.' ];

	return [
		`Use the WordPress.com connector to copy the ${ slug } starter site. When the copy is ready, check its status and give me the full preview link it returns. The plain site address only shows a Coming Soon page.`,
		...goal,
		'Start with what you already know from this chat, your memory of me, and my WordPress.com profile. Tell me what you’ve filled in, so I can correct it.',
		'Then ask me about the rest, up to three questions at a time. Use your interactive question tool with tappable options if you have one, rather than writing the questions as text. Turn each question into a short choice between common answers or approaches that fit this kind of site. Don’t offer made-up names, places or amounts as options. If a question only works as free text, like my name, ask it in the chat instead.',
		'Wait for my answers before asking more, and don’t show me the full list. Let me skip anything, or paste a link or text about me instead. If an answer covers a later question, don’t ask that one.',
		'Then edit the text and images on the site to fit my answers. Don’t make up facts such as prices, reviews or contact details. If I skipped something, replace the sample text with something neutral.',
		'When you’re done, check the copy’s status again for its current expiry date. Then finish with a short, friendly message that covers:',
		[
			'- The preview link, so I can look at the site on my computer and phone.',
			'- Two or three specific edits you could make next. Tell me I can keep asking you for changes right here.',
			'- How long the preview will stay up, using the expiry date from the connector. Explain that editing the site’s content or design extends it.',
			'- How to launch: when I’m happy with the site, I can choose a domain and a paid plan to make it public. Give me the launch link if the connector returned one. Otherwise, tell me to select the “Pick a plan” button in the banner on the preview. Don’t build a link yourself, quote plan prices or push me to buy.',
		].join( '\n' ),
	].join( '\n\n' );
}

function AgentLinks( { prompt }: { prompt: string } ) {
	const recordSiteStartersEvent = useRecordSiteStartersEvent();
	return (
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
					<img src={ tool.logo } alt="" width={ 24 } height={ 24 } />
					{ sprintf(
						/* translators: %s: an AI tool's name, ChatGPT or Claude. */
						__( 'Continue in %s' ),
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
	);
}

type CopyStatus = 'copying' | 'copied' | 'failed' | 'recopied';

type PromptModalProps = {
	prompt: string;
	status: CopyStatus;
	onCopy: () => void;
	onClose: () => void;
};

function PromptModal( { prompt, status, onCopy, onClose }: PromptModalProps ) {
	const locale = useLocale();
	const promptId = useId();
	const promptRef = useRef< HTMLTextAreaElement >( null );
	const [ expanded, setExpanded ] = useState( false );
	const copied = status === 'copied' || status === 'recopied';

	// If the clipboard is blocked, opening the prompt should leave it ready to copy.
	useEffect( () => {
		if ( expanded && status === 'failed' ) {
			promptRef.current?.focus();
			promptRef.current?.select();
		}
	}, [ expanded, status ] );

	return (
		<Modal
			className="site-starter-prompt-modal"
			overlayClassName="site-starter-prompt-modal__overlay"
			__experimentalHideHeader
			contentLabel={ __( 'Build with AI' ) }
			onRequestClose={ onClose }
		>
			<div className="site-starter-prompt-modal__header">
				<h2>{ __( 'Build with AI' ) }</h2>
				<Button
					className="site-starter-prompt-modal__close"
					__next40pxDefaultSize
					size="compact"
					icon={ close }
					label={ __( 'Close' ) }
					onClick={ onClose }
				/>
			</div>
			<p className="site-starter-prompt-modal__intro">
				{ __( 'Choose an app to start a chat about this design.' ) }
			</p>
			<AgentLinks prompt={ prompt } />

			<div className="site-starter-prompt-modal__clipboard">
				<div className="site-starter-prompt-modal__status" role="status">
					<Icon
						icon={ copied ? check : info }
						size={ 24 }
						className={ copied ? 'is-copied' : undefined }
					/>
					<span>
						{ status === 'copied' && __( 'Prompt copied to your clipboard' ) }
						{ status === 'recopied' && __( 'Prompt copied again' ) }
						{ status === 'copying' && __( 'Copying prompt…' ) }
						{ status === 'failed' && __( 'Couldn’t copy the prompt' ) }
						<span className="site-starter-prompt-modal__hint">
							{ status === 'failed'
								? __( 'You can still choose an app or copy the text manually.' )
								: __( 'Paste it into any other AI app.' ) }
						</span>
					</span>
				</div>
				<div className="site-starter-prompt-modal__controls">
					<Button
						__next40pxDefaultSize
						size="compact"
						className="site-starter-prompt-modal__toggle"
						aria-label={ expanded ? __( 'Hide prompt' ) : __( 'View prompt' ) }
						aria-expanded={ expanded }
						aria-controls={ promptId }
						onClick={ () => setExpanded( ! expanded ) }
					>
						{ expanded ? __( 'Hide' ) : __( 'View' ) }
						<Icon icon={ expanded ? chevronUp : chevronDown } size={ 16 } />
					</Button>
					<Button
						__next40pxDefaultSize
						size="compact"
						icon={ copy }
						iconSize={ 18 }
						label={ __( 'Copy prompt' ) }
						showTooltip
						onClick={ onCopy }
						aria-disabled={ status === 'copying' }
					/>
				</div>
				<div id={ promptId } hidden={ ! expanded } className="site-starter-prompt-modal__details">
					<textarea
						className="site-starter-prompt-modal__prompt"
						dir="auto"
						aria-label={ __( 'Starter prompt' ) }
						readOnly
						value={ prompt }
						ref={ promptRef }
					/>
				</div>
			</div>

			<p className="site-starter-prompt-modal__footer">
				<ExternalLink href={ localizeUrl( 'https://wordpress.com/support/mcp/', locale ) }>
					{ __( 'Connect any AI to WordPress.com' ) }
				</ExternalLink>
			</p>
		</Modal>
	);
}

/** The sidebar and full preview use the same handoff to the visitor's AI app. */
export function StarterPrompt( { prompt, className }: { prompt: string; className?: string } ) {
	const recordSiteStartersEvent = useRecordSiteStartersEvent();
	const [ status, setStatus ] = useState< CopyStatus | null >( null );
	const attempt = useRef( 0 );

	useEffect( () => {
		if ( status === 'recopied' ) {
			const timeout = setTimeout( () => setStatus( 'copied' ), COPIED_DURATION_MS );
			return () => clearTimeout( timeout );
		}
	}, [ status ] );

	// Start the write in the click handler while the browser still has a user gesture.
	// The app links work independently, even if the browser declines clipboard access.
	const copyPrompt = async () => {
		if ( status === 'copying' ) {
			return;
		}
		const request = ++attempt.current;
		setStatus( 'copying' );
		try {
			await navigator.clipboard.writeText( prompt );
		} catch {
			if ( request === attempt.current ) {
				setStatus( 'failed' );
			}
			return;
		}
		if ( request === attempt.current ) {
			setStatus( status === 'copied' || status === 'recopied' ? 'recopied' : 'copied' );
			recordSiteStartersEvent( 'calypso_site_starters_prompt_copy' );
		}
	};

	return (
		<>
			<Button
				__next40pxDefaultSize
				className={ clsx( 'site-starter-prompt', className ) }
				variant="secondary"
				aria-haspopup="dialog"
				onClick={ () => {
					void copyPrompt();
					recordSiteStartersEvent( 'calypso_site_starters_prompt_modal_open' );
				} }
			>
				<span className="site-starter-prompt__logos" aria-hidden="true">
					{ AI_TOOLS.map( ( tool ) => (
						<img key={ tool.key } src={ tool.logo } alt="" width={ 20 } height={ 20 } />
					) ) }
				</span>
				{ __( 'Build with AI' ) }
			</Button>
			{ status && (
				<PromptModal
					prompt={ prompt }
					status={ status }
					onCopy={ copyPrompt }
					onClose={ () => {
						// A late clipboard response must not reopen the dialog.
						attempt.current++;
						setStatus( null );
					} }
				/>
			) }
		</>
	);
}
