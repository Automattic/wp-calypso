import type { HomeLayout } from '@automattic/api-core';

/**
 * The steps My Home walks a site through after the automatic revert that
 * follows an expired plan: buy a plan again, move back to Atomic, then
 * restore the backup taken before the revert.
 */
export type AtomicRevivalStep = 'renew-plan' | 'activate-hosting' | 'restore-backup';

/** My Home's card for each step. */
export const ATOMIC_REVIVAL_CARDS: Record< AtomicRevivalStep, string > = {
	'renew-plan': 'home-task-reactivate-expired-plan',
	'activate-hosting': 'home-task-reactivate-atomic-transfer',
	'restore-backup': 'home-task-reactivate-restore-backup',
};

/** My Home's view for each step. */
const ATOMIC_REVIVAL_VIEWS: Record< string, AtomicRevivalStep > = {
	VIEW_REACTIVATE_EXPIRED_PLAN: 'renew-plan',
	VIEW_REACTIVATE_ATOMIC_TRANSFER: 'activate-hosting',
	VIEW_REACTIVATE_RESTORE_BACKUP: 'restore-backup',
};

/**
 * The revival step of My Home's layout, or null when it shows none. The
 * server decides: it knows the revert was the automatic one, which step the
 * site has reached, and whether the reader has dismissed the flow.
 *
 * Read from the view rather than its cards: the two-column layout moves the
 * view's card out of `primary` into `secondary`.
 */
export function getAtomicRevivalStep(
	layout: HomeLayout | null | undefined
): AtomicRevivalStep | null {
	return ATOMIC_REVIVAL_VIEWS[ layout?.view_name ?? '' ] ?? null;
}
