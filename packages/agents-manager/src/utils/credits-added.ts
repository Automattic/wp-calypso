import { _n, sprintf } from '@wordpress/i18n';
import { parseCreditSnapshot } from './live-credits';
import type { NoticeConfig } from '@automattic/agenttic-ui';

/** How long the confirmation shows after a top-up appears in the balance. */
export const CREDITS_ADDED_NOTICE_DURATION = 5000;

/**
 * The credits a top-up added between two balances, from the rise in top-up credits bought.
 * Undefined when nothing was bought or either total is unknown, so the first balance only sets
 * the baseline.
 */
export function getCreditsAdded( previous?: number, purchased?: number ): number | undefined {
	return previous !== undefined && purchased !== undefined && purchased > previous
		? purchased - previous
		: undefined;
}

/**
 * The top-up credits bought so far in a raw balance, read through the balance parser as the chat
 * reads it. Undefined when the balance doesn't say, or the parser drops the balance or its top-ups.
 */
export function getTopUpCreditsPurchased( snapshot: unknown, siteId: number ): number | undefined {
	return parseCreditSnapshot( snapshot, siteId )?.top_up_credits_purchased ?? undefined;
}

/** The confirmation after a top-up, as the chat and Image Studio show it. */
export function getCreditsAddedNotice(
	amount: number,
	action?: NoticeConfig[ 'action' ]
): NoticeConfig {
	return {
		message: sprintf(
			/* translators: %s: number of credits added by a top-up. */
			_n( '%s credit added', '%s credits added', amount, __i18n_text_domain__ ),
			amount.toLocaleString()
		),
		status: 'success',
		action,
	};
}
