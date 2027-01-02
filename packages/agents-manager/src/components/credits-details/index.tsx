import { Button } from '@wordpress/components';
import { __, sprintf } from '@wordpress/i18n';
import clsx from 'clsx';
import {
	type CreditsPool,
	type CreditsStatus,
	clampPercent,
	formatCreditsDetail,
	formatCreditsLeft,
	formatPercent,
	getCreditsLabel,
	isCreditsExhausted,
} from '../../utils/credits';
import type { CreditsPurchaseAction } from '../../utils/credits-access';
import './style.scss';

/** A purchase link that opens a new tab, or, with no `href`, a button that runs `onClick` only. */
export interface CreditsDetailsButton extends Omit< CreditsPurchaseAction, 'href' > {
	href?: string;
	variant: 'primary' | 'secondary';
}

interface Props {
	status: CreditsStatus;
	/** What the buttons buy, as one sentence above them. */
	offer?: string;
	/** Who to ask, for people who can't buy for the site themselves. */
	purchaseHint?: string;
	buttons: CreditsDetailsButton[];
}

function PoolRow( { pool, isExhausted }: { pool: CreditsPool; isExhausted: boolean } ) {
	// Top-ups have no allowance or reset, so the row shows their balance, never the exhausted style.
	if ( pool.id === 'topups' ) {
		const balance = formatCreditsLeft( pool.remaining );
		return (
			<div
				className="agents-manager-credits-details__pool agents-manager-credits-details__pool--balance-only"
				role="group"
				aria-label={ sprintf(
					/* translators: 1: pool name, 2: credits left in the pool, e.g. "67k credits left" */
					__( '%1$s, %2$s', __i18n_text_domain__ ),
					pool.label,
					balance
				) }
			>
				<div className="agents-manager-credits-details__pool-header">
					<span className="agents-manager-credits-details__pool-label">{ pool.label }</span>
					<span className="agents-manager-credits-details__pool-balance">{ balance }</span>
				</div>
				<div className="agents-manager-credits-details__pool-detail">
					{ __( 'Used after your plan. Never expire.', __i18n_text_domain__ ) }
				</div>
			</div>
		);
	}
	const percent = clampPercent( pool.percent );
	const percentLabel = formatPercent( pool.percent );
	const detail = formatCreditsDetail( pool );
	return (
		<div
			className="agents-manager-credits-details__pool"
			role="group"
			aria-label={
				pool.dateLabel
					? sprintf(
							/* translators: 1: pool name, 2: percentage left, 3: reset or expiry date */
							__( '%1$s, %2$s%% left, %3$s', __i18n_text_domain__ ),
							pool.label,
							percentLabel,
							pool.dateLabel
						)
					: sprintf(
							/* translators: 1: pool name, 2: percentage left */
							__( '%1$s, %2$s%% left', __i18n_text_domain__ ),
							pool.label,
							percentLabel
						)
			}
		>
			<div className="agents-manager-credits-details__pool-header">
				<span className="agents-manager-credits-details__pool-label">{ pool.label }</span>
				{ pool.dateLabel && (
					<span className="agents-manager-credits-details__pool-date">{ pool.dateLabel }</span>
				) }
				<span
					className={ clsx( 'agents-manager-credits-details__pool-percent', {
						'agents-manager-credits-details__pool-percent--exhausted': isExhausted,
					} ) }
				>
					{ sprintf(
						/* translators: %s: percentage of credits left, e.g. "72", "<1" or "0" */
						__( '%s%%', __i18n_text_domain__ ),
						percentLabel
					) }
				</span>
			</div>
			<div className="agents-manager-credits-details__bar" aria-hidden="true">
				<div
					className="agents-manager-credits-details__bar-fill"
					style={ { width: `${ percent }%` } }
				/>
			</div>
			{ detail && ! isExhausted && (
				<div className="agents-manager-credits-details__pool-detail">{ detail }</div>
			) }
		</div>
	);
}

/**
 * Where the site's credits stand, as the credits popover and the `/credits` reply both draw it:
 * the combined balance, each pool, then what can be bought or who to ask. Each surface draws its
 * own frame and title around it.
 */
export function CreditsDetails( { status, offer, purchaseHint, buttons }: Props ) {
	const isExhausted = isCreditsExhausted( status );

	return (
		<div className="agents-manager-credits-details">
			<p className="agents-manager-credits-details__total">{ getCreditsLabel( status ) }</p>
			{ status.pools.map( ( pool ) => (
				<PoolRow key={ pool.id } pool={ pool } isExhausted={ isExhausted } />
			) ) }
			{ isExhausted && (
				<p className="agents-manager-credits-details__message">
					{ status.plan === 'free'
						? __( 'You’ve used all your free credits.', __i18n_text_domain__ )
						: __( 'You’ve used all your site credits.', __i18n_text_domain__ ) }
				</p>
			) }
			{ offer && <p className="agents-manager-credits-details__offer">{ offer }</p> }
			{ purchaseHint && (
				<p className="agents-manager-credits-details__message">{ purchaseHint }</p>
			) }
			{ buttons.length > 0 && (
				<div className="agents-manager-credits-details__actions">
					{ buttons.map( ( button ) => (
						<Button
							key={ button.label }
							className="agents-manager-credits-details__cta"
							variant={ button.variant }
							onClick={ button.onClick }
							href={ button.href }
							target={ button.target }
							rel={ button.rel }
							__next40pxDefaultSize
						>
							{ button.label }
						</Button>
					) ) }
				</div>
			) }
		</div>
	);
}
