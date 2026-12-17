import { localizeUrl, useLocale } from '@automattic/i18n-utils';
import { Button, ExternalLink, Modal } from '@wordpress/components';
import { useId, useState } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { check, chevronDown, chevronUp, close, copy, Icon } from '@wordpress/icons';
import clsx from 'clsx';
import { OTHER_AI_TOOLS } from 'calypso/site-starters/lib/ai-tools';

// The header and close button share the Build with AI modal's look.
import '../starter-prompt/style.scss';
import './other-ai-modal.scss';

type CopyStatus = 'idle' | 'copied' | 'failed';

function getStepOneHint( status: CopyStatus ) {
	switch ( status ) {
		case 'copied':
			return __( 'You copied the prompt.' );
		case 'failed':
			return __( 'Your browser blocked the copy. Select the prompt below and copy it.' );
		default:
			return __( 'It tells your AI what to build.' );
	}
}

type OtherAiModalProps = {
	prompt: string;
	onCopy?: () => void;
	onClose: () => void;
};

/**
 * How to take the prompt to an AI app with no button of its own: copy it, connect the app to
 * WordPress.com, paste it in.
 */
export function OtherAiModal( { prompt, onCopy, onClose }: OtherAiModalProps ) {
	const locale = useLocale();
	const promptId = useId();
	const [ expanded, setExpanded ] = useState( false );
	const [ status, setStatus ] = useState< CopyStatus >( 'idle' );
	const copied = status === 'copied';

	// Write in the click handler, while the browser still has the user gesture.
	const copyPrompt = async () => {
		try {
			await navigator.clipboard.writeText( prompt );
			setStatus( 'copied' );
			onCopy?.();
		} catch {
			setStatus( 'failed' );
		}
	};

	return (
		<Modal
			className="site-starter-prompt-modal site-starter-other-ai"
			overlayClassName="site-starter-prompt-modal__overlay"
			__experimentalHideHeader
			contentLabel={ __( 'Use another AI' ) }
			onRequestClose={ onClose }
		>
			<div className="site-starter-prompt-modal__header">
				<h2>{ __( 'Use another AI' ) }</h2>
				<Button
					className="site-starter-prompt-modal__close"
					__next40pxDefaultSize
					size="compact"
					icon={ close }
					label={ __( 'Close' ) }
					onClick={ onClose }
				/>
			</div>

			<ol className="site-starter-other-ai__steps">
				<li className={ clsx( 'site-starter-other-ai__step', { 'is-done': copied } ) }>
					<span className="site-starter-other-ai__marker" aria-hidden="true">
						{ copied ? <Icon icon={ check } size={ 20 } /> : '1' }
					</span>
					<div className="site-starter-other-ai__body">
						<h3>{ __( 'Copy the prompt' ) }</h3>
						<p role="status">{ getStepOneHint( status ) }</p>
						<div className="site-starter-other-ai__actions">
							<Button __next40pxDefaultSize variant="secondary" onClick={ copyPrompt }>
								{ status === 'idle' ? __( 'Copy prompt' ) : __( 'Copy again' ) }
								<Icon icon={ copy } size={ 18 } />
							</Button>
							<Button
								__next40pxDefaultSize
								variant="tertiary"
								aria-expanded={ expanded }
								aria-controls={ promptId }
								onClick={ () => setExpanded( ! expanded ) }
							>
								{ __( 'Read prompt' ) }
								<Icon icon={ expanded ? chevronUp : chevronDown } size={ 18 } />
							</Button>
						</div>
						<textarea
							id={ promptId }
							hidden={ ! expanded && status !== 'failed' }
							className="site-starter-other-ai__prompt"
							dir="auto"
							aria-label={ __( 'Prompt' ) }
							readOnly
							value={ prompt }
						/>
					</div>
				</li>
				<li className="site-starter-other-ai__step">
					<span className="site-starter-other-ai__marker" aria-hidden="true">
						2
					</span>
					<div className="site-starter-other-ai__body">
						<h3>{ __( 'Connect your AI to WordPress.com' ) }</h3>
						<p>{ __( 'You only do this once. It lets your AI build the site for you.' ) }</p>
						<ExternalLink href={ localizeUrl( 'https://wordpress.com/support/mcp/', locale ) }>
							{ __( 'How to connect' ) }
						</ExternalLink>
					</div>
				</li>
				<li className="site-starter-other-ai__step">
					<span className="site-starter-other-ai__marker" aria-hidden="true">
						3
					</span>
					<div className="site-starter-other-ai__body">
						<h3>{ __( 'Paste it into your AI' ) }</h3>
						<p>{ __( 'Open your AI app, paste the prompt and send it.' ) }</p>
						<ul className="site-starter-other-ai__apps">
							{ OTHER_AI_TOOLS.map( ( tool ) => (
								<li key={ tool.key }>
									<img src={ tool.logo } alt="" width={ 24 } height={ 24 } />
									{ tool.name }
								</li>
							) ) }
						</ul>
					</div>
				</li>
			</ol>
		</Modal>
	);
}
