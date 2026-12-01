import type { HomeLayout } from '@automattic/api-core';

/** My Home's steps back to Atomic after the automatic revert for an expired plan. */
export type AtomicRevivalStep = 'renew-plan' | 'activate-hosting' | 'restore-backup';

export const ATOMIC_REVIVAL_VIEWS: Record< AtomicRevivalStep, string > = {
	'renew-plan': 'VIEW_REACTIVATE_EXPIRED_PLAN',
	'activate-hosting': 'VIEW_REACTIVATE_ATOMIC_TRANSFER',
	'restore-backup': 'VIEW_REACTIVATE_RESTORE_BACKUP',
};

/**
 * The revival step My Home's layout shows, or null. Read from the view, not
 * its cards: the two-column layout moves the card out of `primary`.
 */
export function getAtomicRevivalStep(
	layout: HomeLayout | null | undefined
): AtomicRevivalStep | null {
	const steps = Object.keys( ATOMIC_REVIVAL_VIEWS ) as AtomicRevivalStep[];
	return steps.find( ( step ) => ATOMIC_REVIVAL_VIEWS[ step ] === layout?.view_name ) ?? null;
}
