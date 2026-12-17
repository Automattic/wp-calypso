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
		// ChatGPT shows its own question cards without being asked to.
		namesQuestionTool: false,
		getUrl: ( prompt: string ) => `https://chatgpt.com/?q=${ encodeURIComponent( prompt ) }`,
	},
	{
		key: 'claude',
		name: 'Claude',
		logo: LOGO_BASE_URL + 'claude.svg',
		namesQuestionTool: true,
		getUrl: ( prompt: string ) => `https://claude.ai/new?q=${ encodeURIComponent( prompt ) }`,
	},
];

/**
 * The message the AI app starts with. It isn't translated, since it's written for the agent.
 */
export function getStarterPrompt(
	slug: string,
	questions: SiteStarterQuestion[],
	{
		namesQuestionTool = false,
		answered = [],
	}: {
		namesQuestionTool?: boolean;
		/** What the visitor already filled in on the page, so the agent doesn't ask again. */
		answered?: StarterAnswer[];
	} = {}
): string {
	const known = answered.filter( ( { label, answer } ) => label.trim() && answer.trim() );
	const knownLabels = new Set( known.map( ( { label } ) => label ) );
	const labels = getSupportedQuestions( questions )
		.filter( ( { label } ) => label.trim() && ! knownLabels.has( label ) )
		.map( ( { label }, index ) => `${ index + 1 }. ${ label }` );
	const facts = known.map( ( { label, answer } ) => `- ${ label }: ${ answer.trim() }` );

	const ask = labels.length
		? 'While it copies, use what you already know about me to answer the questions below, and ask me about the rest, up to three at a time.'
		: 'While it copies, find out what the site is for and what I want to change. Use what you already know about me, and ask me about the rest, up to three questions at a time.';

	const how = namesQuestionTool
		? 'Use your interactive question tool, with options to tap where that makes sense.'
		: 'Make them quick to answer, with options to pick from where that makes sense.';

	const wait = namesQuestionTool
		? 'Wait for my reply before you continue.'
		: 'End your message with the questions and wait for my reply.';

	return [
		`Use the WordPress.com connector to copy the ${ slug } starter site, and help me make it mine.`,
		`${ ask } ${ how } I can skip any of them, or paste a link or text about me instead. ${ wait }`,
		'Then edit the text and images to fit my answers. Don’t make up facts about me or my business, and replace sample details I haven’t confirmed with something neutral.',
		'When you’re done, give me the preview link and tell me how long it will stay up, what you could change next, and how to launch the site when I’m ready.',
		...( facts.length ? [ 'What I’ve told you already:', facts.join( '\n' ) ] : [] ),
		...( labels.length ? [ 'Questions:', labels.join( '\n' ) ] : [] ),
	].join( '\n\n' );
}

export type StarterAnswer = { label: string; answer: string };

export type StarterPromptSource = {
	slug: string;
	questions: SiteStarterQuestion[];
	answered?: StarterAnswer[];
};

function AgentLinks( { slug, questions, answered }: StarterPromptSource ) {
	const recordSiteStartersEvent = useRecordSiteStartersEvent();
	return (
		<div className="site-starter-prompt-modal__tools">
			{ AI_TOOLS.map( ( tool ) => (
				<Button
					__next40pxDefaultSize
					key={ tool.key }
					className="site-starter-prompt-modal__tool"
					variant="secondary"
					href={ tool.getUrl(
						getStarterPrompt( slug, questions, {
							namesQuestionTool: tool.namesQuestionTool,
							answered,
						} )
					) }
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

/**
 * Copies the prompt, and says how it went. The write starts in the click handler while the browser
 * still has a user gesture. The app links work independently, even if the clipboard is blocked.
 */
export function usePromptCopy( prompt: string ) {
	const recordSiteStartersEvent = useRecordSiteStartersEvent();
	const [ status, setStatus ] = useState< CopyStatus | null >( null );
	const attempt = useRef( 0 );

	useEffect( () => {
		if ( status === 'recopied' ) {
			const timeout = setTimeout( () => setStatus( 'copied' ), COPIED_DURATION_MS );
			return () => clearTimeout( timeout );
		}
	}, [ status ] );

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

	const reset = () => {
		// A late clipboard response must not bring the status back.
		attempt.current++;
		setStatus( null );
	};

	return { status, copyPrompt, reset };
}

type AiHandoffProps = StarterPromptSource & {
	/** The prompt to copy: the one any app can use. */
	prompt: string;
	status: CopyStatus | null;
	onCopy: () => void;
	intro?: string;
};

/**
 * The apps to open the prompt in, the prompt to copy or read, and the setup guide: the body of the
 * Build with AI dialog, and the AI half of Make it yours.
 */
export function AiHandoff( {
	slug,
	questions,
	answered,
	prompt,
	status,
	onCopy,
	intro,
}: AiHandoffProps ) {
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
		<>
			<p className="site-starter-prompt-modal__intro">
				{ intro ?? __( 'Choose an app to start a chat about this design.' ) }
			</p>
			<AgentLinks slug={ slug } questions={ questions } answered={ answered } />

			<div className="site-starter-prompt-modal__clipboard">
				<div className="site-starter-prompt-modal__status" role="status">
					<Icon
						icon={ copied ? check : info }
						size={ 24 }
						className={ copied ? 'is-copied' : undefined }
					/>
					<span>
						{ ! status && __( 'Your prompt' ) }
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
		</>
	);
}

type PromptModalProps = StarterPromptSource & {
	prompt: string;
	status: CopyStatus;
	onCopy: () => void;
	onClose: () => void;
};

function PromptModal( { prompt, status, onCopy, onClose, ...source }: PromptModalProps ) {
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
			<AiHandoff { ...source } prompt={ prompt } status={ status } onCopy={ onCopy } />
		</Modal>
	);
}

/** The sidebar and full preview use the same handoff to the visitor's AI app. */
export function StarterPrompt( {
	className,
	...source
}: StarterPromptSource & { className?: string } ) {
	const prompt = getStarterPrompt( source.slug, source.questions, {
		answered: source.answered,
	} );
	const recordSiteStartersEvent = useRecordSiteStartersEvent();
	const { status, copyPrompt, reset } = usePromptCopy( prompt );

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
					{ ...source }
					prompt={ prompt }
					status={ status }
					onCopy={ copyPrompt }
					onClose={ reset }
				/>
			) }
		</>
	);
}
