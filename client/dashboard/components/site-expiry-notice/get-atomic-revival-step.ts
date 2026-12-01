import type { Site, SiteOptions } from '@automattic/api-core';

/**
 * The steps My Home walks a site through after the automatic revert that
 * follows an expired plan: buy a plan again, move back to Atomic, then
 * restore the backup taken before the revert.
 */
export type AtomicRevivalStep = NonNullable< SiteOptions[ 'atomic_revival_step' ] >;

/** My Home's view for each step; dismissing the step skips it. */
export const ATOMIC_REVIVAL_VIEWS: Record< AtomicRevivalStep, string > = {
	'renew-plan': 'VIEW_REACTIVATE_EXPIRED_PLAN',
	'activate-hosting': 'VIEW_REACTIVATE_ATOMIC_TRANSFER',
	'restore-backup': 'VIEW_REACTIVATE_RESTORE_BACKUP',
};

/**
 * The revival step the server puts the site on, null when it shows none, or
 * undefined while the backend does not send the option yet. The server
 * decides with My Home's own rules: it knows the revert was the automatic
 * one, which step the site has reached, and whether the reader has dismissed
 * the flow. A value it does not recognise counts as no step.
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
