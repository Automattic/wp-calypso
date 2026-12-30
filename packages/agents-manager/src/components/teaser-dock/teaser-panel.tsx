import { AgentUI } from '@automattic/agenttic-ui';
import { Button, ExternalLink } from '@wordpress/components';
import { useFocusReturn } from '@wordpress/compose';
import { createInterpolateElement } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import clsx from 'clsx';
import { useAgentsManagerContext } from '../../contexts';
import useFloatingPanelProps from '../../hooks/use-floating-panel-props';
import { getTeaserUpgradeUrl } from '../../utils/teaser-upgrade-url';
import { recordAgentsManagerTracksEvent } from '../../utils/tracks';
import ChatHeader from '../chat-header';
import { AI } from '../icons';
import { TeaserVideo } from './teaser-video';
import type { AgentTeaserData } from './types';
import type { MouseEvent } from 'react';
import './style.scss';

interface Props {
	teaser: AgentTeaserData;
	/** Indicates if the panel is docked in the sidebar. */
	isDocked: boolean;
	/** Indicates if the panel is expanded (floating mode). */
	isOpen: boolean;
	/** Called when the panel is closed. */
	onClose: () => void;
	/** Called when the panel is expanded (floating mode). */
	onExpand: () => void;
}

// The teaser has no menu actions, and an empty list hides the header's menu button.
const NO_HEADER_OPTIONS: [] = [];

/**
 * The agent's panel with an upgrade prompt in place of the chat. It uses the
 * chat's container and header, so it docks, floats and closes as the chat does.
 */
export function TeaserPanel( { teaser, isDocked, isOpen, onClose, onExpand }: Props ) {
	const { sectionName } = useAgentsManagerContext();
	const floatingPanelProps = useFloatingPanelProps();
	// Closing unmounts the panel, which would drop focus onto the page; this hands it
	// back to the entry button that opened it, when focus was inside the panel.
	const focusReturnRef = useFocusReturn();
	const title = __( 'WordPress Agent', __i18n_text_domain__ );
	// The Site Editor changes page without a reload or a render of this panel, so the link is
	// also brought up to date as it is used: on a press, which comes before a new-tab or menu
	// open, and on the click a keyboard sends.
	const getUpgradeUrl = () => getTeaserUpgradeUrl( teaser.upgradeUrl, window.location.href );
	const refreshUpgradeUrl = ( event: { currentTarget: HTMLAnchorElement } ) => {
		event.currentTarget.href = getUpgradeUrl();
	};

	return (
		<AgentUI.Container
			{ ...floatingPanelProps }
			className={ clsx( 'agenttic', { dark: isDocked } ) }
			messages={ [] }
			isProcessing={ false }
			error={ null }
			onSubmit={ () => {} }
			variant={ isDocked ? 'embedded' : 'floating' }
			freeDrag={ ! isDocked }
			resizable={ ! isDocked }
			floatingChatState={ isOpen ? 'expanded' : 'minimized' }
			triggerTitle={ title }
			onClose={ onClose }
			onExpand={ onExpand }
			expandOnHover={ false }
		>
			<AgentUI.ConversationView ref={ focusReturnRef }>
				{ /* The header shows only its buttons; the section below carries the panel's name. */ }
				<ChatHeader onClose={ onClose } options={ NO_HEADER_OPTIONS } isDocked={ isDocked } />
				<section className="agents-manager-teaser" aria-label={ title }>
					<AI size={ 32 } className="agents-manager-teaser__icon" />
					<h2 className="agents-manager-teaser__title">
						{ __( 'Meet the WordPress Agent', __i18n_text_domain__ ) }
					</h2>
					<p className="agents-manager-teaser__description">
						{ createInterpolateElement(
							__(
								/* translators: each span keeps its words together on one line. */
								'An AI agent, built right into your site. Ask it to <span>refine your</span> copy, update your design, or handle <span>day-to-day tasks.</span>',
								__i18n_text_domain__
							),
							{ span: <span /> }
						) }
					</p>
					{ teaser.videoUrl && (
						<TeaserVideo url={ teaser.videoUrl } posterUrl={ teaser.posterUrl } />
					) }
					<Button
						className="agents-manager-teaser__upgrade"
						variant="primary"
						href={ getUpgradeUrl() }
						__next40pxDefaultSize
						onPointerDown={ refreshUpgradeUrl }
						onClick={ ( event: MouseEvent< HTMLAnchorElement > ) => {
							refreshUpgradeUrl( event );
							recordAgentsManagerTracksEvent( 'calypso_agents_manager_teaser_upgrade_click', {
								section: sectionName,
								variation: teaser.variation,
								// The link leaves the page in the same tick. Tracks then sends it with a
								// keepalive request, which outlives the page, instead of an image.
								use_beacon: true,
							} );
							// Checkout treats a tab with an opener as its popup, and its close button then does nothing.
							window.opener = null;
						} }
					>
						{ __( 'Upgrade to use the WordPress Agent', __i18n_text_domain__ ) }
					</Button>
					<p className="agents-manager-teaser__note">
						{ createInterpolateElement(
							__(
								/* translators: the span keeps its words together on one line. */
								'Included in every paid plan, with a <span>money-back guarantee.</span>',
								__i18n_text_domain__
							),
							{ span: <span /> }
						) }
					</p>
					{ teaser.tourUrl && (
						<ExternalLink
							className="agents-manager-teaser__tour"
							href={ teaser.tourUrl }
							rel="noopener noreferrer"
						>
							{ __( 'Watch the full tour', __i18n_text_domain__ ) }
						</ExternalLink>
					) }
				</section>
			</AgentUI.ConversationView>
		</AgentUI.Container>
	);
}
