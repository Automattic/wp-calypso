import { Button, ExternalLink } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { Icon, play } from '@wordpress/icons';
import type { AgentIntro as AgentIntroContent } from '../../utils/agent-intro';
import './style.scss';

interface AgentIntroProps {
	intro: AgentIntroContent;
}

/**
 * The body of the empty chat for a site that hasn't met the agent: what it does, over
 * the demo video. The empty view renders the heading above it, and `AgentIntroStart`
 * takes the chat input's place below.
 */
export function AgentIntro( { intro }: AgentIntroProps ) {
	return (
		<div className="agents-manager-agent-intro">
			<p className="agents-manager-agent-intro__description">{ intro.description }</p>
			{ /* A placeholder: the demo video isn't here yet. */ }
			<div className="agents-manager-agent-intro__video" aria-hidden="true">
				<span className="agents-manager-agent-intro__play">
					<Icon icon={ play } size={ 24 } />
				</span>
			</div>
		</div>
	);
}

interface AgentIntroStartProps {
	intro: AgentIntroContent;
	/** A turn is running, credits are being checked, or the button was just pressed: it waits. */
	busy?: boolean;
	onStart: () => void;
}

/** In place of the chat input on the empty chat: the button that starts the introduction, and its terms. */
export function AgentIntroStart( { intro, busy = false, onStart }: AgentIntroStartProps ) {
	return (
		<div className="agents-manager-agent-intro-footer">
			<Button
				className="agents-manager-agent-intro-footer__action"
				variant="primary"
				__next40pxDefaultSize
				disabled={ busy }
				accessibleWhenDisabled
				onClick={ onStart }
			>
				{ intro.buttonLabel }
			</Button>
			<p className="agents-manager-agent-intro-footer__note">{ intro.note }</p>
			{ intro.tourUrl && (
				<ExternalLink className="agents-manager-agent-intro-footer__tour" href={ intro.tourUrl }>
					{ __( 'Watch the full tour', __i18n_text_domain__ ) }
				</ExternalLink>
			) }
		</div>
	);
}

interface AgentIntroUpgradeProps {
	intro: AgentIntroContent;
	upgradeUrl: string;
}

/** In place of the chat input after the introduction: the upgrade that continues the conversation. */
export function AgentIntroUpgrade( { intro, upgradeUrl }: AgentIntroUpgradeProps ) {
	return (
		<div className="agents-manager-agent-intro-footer">
			<p className="agents-manager-agent-intro-footer__description">{ intro.upgradeDescription }</p>
			<Button
				className="agents-manager-agent-intro-footer__action"
				variant="primary"
				__next40pxDefaultSize
				href={ upgradeUrl }
			>
				{ intro.upgradeLabel }
			</Button>
			<p className="agents-manager-agent-intro-footer__note">{ intro.upgradeNote }</p>
		</div>
	);
}
