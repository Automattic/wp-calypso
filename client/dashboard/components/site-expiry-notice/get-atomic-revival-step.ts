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

const STEPS = Object.keys( ATOMIC_REVIVAL_CARDS ) as AtomicRevivalStep[];

/**
 * The revival step My Home's layout puts first, or null when it shows none.
 * The server decides: it knows the revert was the automatic one, which step
 * the site has reached, and whether the reader has dismissed the flow.
 */
export function getAtomicRevivalStep(
	layout: HomeLayout | null | undefined
): AtomicRevivalStep | null {
	const primary = Array.isArray( layout?.primary ) ? layout.primary : [];
	for ( const card of primary ) {
		const step = STEPS.find( ( candidate ) => ATOMIC_REVIVAL_CARDS[ candidate ] === card );
		if ( step ) {
			return step;
		}
	}
	return null;
}
