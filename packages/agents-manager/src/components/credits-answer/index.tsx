import { VisuallyHidden } from '@wordpress/components';
import { useInstanceId } from '@wordpress/compose';
import { useEffect, useState } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { getCreditsAnswerStatus, getCreditsAnswerSummary } from '../../utils/credits-command';
import { getCreditsOffer } from '../../utils/credits-offer';
import { CreditsDetails } from '../credits-details';
import type { CreditsAnswerAction } from '../../hooks/use-credits';
import type { CreditsStatus } from '../../utils/credits';
import './style.scss';

/** A card older than this is history, so it isn't announced again when the chat remounts. */
const ANNOUNCE_WINDOW_MS = 2000;

interface Props {
	status: CreditsStatus;
	/** The purchases to offer, as links that open a new tab. */
	actions: CreditsAnswerAction[];
	/** Shown instead of a button to people who can't buy for the site themselves. */
	purchaseHint?: string;
	createdAt: number;
}

/**
 * Announces a `/credits` reply that has no card (still loading, failed, no AI credits) to screen
 * readers. The text itself is the message's own text part, so this draws nothing.
 */
export function CreditsMessage( { text, createdAt }: { text: string; createdAt: number } ) {
	const [ announcement, setAnnouncement ] = useState( '' );
	useEffect( () => {
		if ( Date.now() - createdAt < ANNOUNCE_WINDOW_MS ) {
			setAnnouncement( text );
		}
	}, [ createdAt, text ] );

	return <VisuallyHidden role="status">{ announcement }</VisuallyHidden>;
}

/**
 * The thread's answer to `/credits`: a card with the credits popover's details, as of the ask, and
 * under them what the purchases the person can make get, or who to ask.
 */
export function CreditsAnswer( { status, actions, purchaseHint, createdAt }: Props ) {
	const titleId = useInstanceId( CreditsAnswer, 'agents-manager-credits-answer__title' );

	// A live region announces what changes after it is in the page, not what it starts with.
	const [ announcement, setAnnouncement ] = useState( '' );
	useEffect( () => {
		if ( Date.now() - createdAt < ANNOUNCE_WINDOW_MS ) {
			setAnnouncement( getCreditsAnswerSummary( status, purchaseHint ) );
		}
	}, [ createdAt, status, purchaseHint ] );

	return (
		<div className="agents-manager-credits-answer">
			<VisuallyHidden role="status">{ announcement }</VisuallyHidden>
			{ /* Opts the card out of the chat's message text, so it draws the popover's sizes. */ }
			<div
				className="agents-manager-credits-answer__card"
				role="group"
				aria-labelledby={ titleId }
				data-agenttic-isolated
			>
				<span id={ titleId } className="agents-manager-credits-answer__title">
					{ __( 'Site credits', __i18n_text_domain__ ) }
				</span>
				<CreditsDetails
					status={ getCreditsAnswerStatus( status ) }
					offer={
						actions.length > 0
							? getCreditsOffer(
									actions.map( ( action ) => action.kind ),
									status
								)
							: undefined
					}
					purchaseHint={ purchaseHint }
					buttons={ actions.map( ( action ) => ( {
						...action,
						variant: actions.length === 1 || action.kind === 'upgrade' ? 'primary' : 'secondary',
					} ) ) }
				/>
			</div>
		</div>
	);
}
