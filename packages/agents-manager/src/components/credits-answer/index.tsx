import { Button, VisuallyHidden } from '@wordpress/components';
import { createInterpolateElement, useEffect, useState } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import { type CreditsStatus, formatCreditsShort } from '../../utils/credits';
import { getCreditsAnswerSummary, getTopUpCreditsRemaining } from '../../utils/credits-command';
import { getCreditsOffer } from '../../utils/credits-offer';
import type { CreditsAnswerAction } from '../../hooks/use-credits';
import './style.scss';

/** A card older than this is history, so it isn't announced again when the chat remounts. */
const ANNOUNCE_WINDOW_MS = 2000;

interface Props {
	status: CreditsStatus;
	/** When the monthly plan credits reset, already formatted for display. */
	resetDate: string;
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
 * The thread's answer to `/credits`: a card with a table of where the site's credits stand, as of the
 * ask, and below it what each purchase the person can make gets, or who to ask.
 */
export function CreditsAnswer( { status, resetDate, actions, purchaseHint, createdAt }: Props ) {
	const plan = status.pools.find( ( pool ) => pool.id === 'plan' );
	const topUps = getTopUpCreditsRemaining( status );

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
			<div className="agents-manager-credits-answer__card">
				<table className="agents-manager-credits-answer__table">
					<caption>{ __( 'Site credits', __i18n_text_domain__ ) }</caption>
					<thead>
						<tr>
							<th scope="col">{ __( 'Source', __i18n_text_domain__ ) }</th>
							<th scope="col">
								{
									/* translators: table column header, a single short word: how many credits are left */
									__( 'Remaining', __i18n_text_domain__ )
								}
							</th>
							<th scope="col">
								{
									/* translators: table column header, a single short word: when the credits reset */
									__( 'Resets', __i18n_text_domain__ )
								}
							</th>
						</tr>
					</thead>
					<tbody>
						{ plan?.remaining !== undefined && (
							<tr>
								<th scope="row">{ plan.label }</th>
								<td>{ formatCreditsShort( plan.remaining ) }</td>
								<td>
									{ sprintf(
										/* translators: %s: the reset date, formatted in UTC, e.g. "Oct 17" */
										__( '%s (UTC)', __i18n_text_domain__ ),
										resetDate
									) }
								</td>
							</tr>
						) }
						{ topUps !== undefined && (
							<tr>
								<th scope="row">{ __( 'Top-ups', __i18n_text_domain__ ) }</th>
								<td>{ formatCreditsShort( topUps ) }</td>
								<td>{ __( 'Never expires', __i18n_text_domain__ ) }</td>
							</tr>
						) }
						{ status.remaining !== undefined &&
							( topUps !== undefined ||
								( plan?.remaining !== undefined && status.remaining !== plan.remaining ) ) && (
								<tr>
									<th scope="row">{ __( 'Total', __i18n_text_domain__ ) }</th>
									<td>{ formatCreditsShort( status.remaining ) }</td>
									<td />
								</tr>
							) }
					</tbody>
				</table>
				{ ( actions.length > 0 || purchaseHint ) && (
					<div className="agents-manager-credits-answer__offers">
						{ actions.length > 1 && (
							<p>{ __( 'Need more credits? Choose an option:', __i18n_text_domain__ ) }</p>
						) }
						{ actions.map( ( action ) => (
							<p key={ action.kind }>
								{ createInterpolateElement( getCreditsOffer( action.kind, status ), {
									strong: <strong />,
								} ) }
							</p>
						) ) }
						{ purchaseHint && <p>{ purchaseHint }</p> }
						{ actions.length > 0 && (
							<div className="agents-manager-credits-answer__actions">
								{ actions.map( ( action ) => (
									<Button
										key={ action.kind }
										variant={
											actions.length === 1 || action.kind === 'upgrade' ? 'primary' : 'secondary'
										}
										href={ action.href }
										target={ action.target }
										rel={ action.rel }
										onClick={ action.onClick }
									>
										{ action.label }
									</Button>
								) ) }
							</div>
						) }
					</div>
				) }
			</div>
		</div>
	);
}
