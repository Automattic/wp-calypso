import type { Site, SiteOptions } from '@automattic/api-core';

export type AtomicRevivalStep = NonNullable< SiteOptions[ 'atomic_revival_step' ] >;

/** My Home's view for each step; skipping any of them hides all three. */
export const ATOMIC_REVIVAL_VIEWS: Record< AtomicRevivalStep, string > = {
	'renew-plan': 'VIEW_REACTIVATE_EXPIRED_PLAN',
	'activate-hosting': 'VIEW_REACTIVATE_ATOMIC_TRANSFER',
	'restore-backup': 'VIEW_REACTIVATE_RESTORE_BACKUP',
};

/**
 * The server's revival step: null for none (an unknown value included), or
 * undefined while the backend does not send the option yet.
 */
export function getAtomicRevivalStep(
	site: Pick< Site, 'options' > | null | undefined
): AtomicRevivalStep | null | undefined {
	if ( ! site?.options || ! ( 'atomic_revival_step' in site.options ) ) {
		return undefined;
	}
	const step = site.options.atomic_revival_step;
	return step && Object.keys( ATOMIC_REVIVAL_VIEWS ).includes( step ) ? step : null;
}
