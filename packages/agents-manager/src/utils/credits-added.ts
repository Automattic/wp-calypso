import { _n, sprintf } from '@wordpress/i18n';
import { isCreditAmount } from './live-credits';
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

/** The top-up credits bought so far in a raw balance, or undefined when it doesn't say or the parser would reject it. */
export function getTopUpCreditsPurchased( snapshot: unknown ): number | undefined {
	const purchased =
		snapshot && typeof snapshot === 'object'
			? ( snapshot as { top_up_credits_purchased?: unknown } ).top_up_credits_purchased
			: undefined;
	return isCreditAmount( purchased ) ? purchased : undefined;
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
