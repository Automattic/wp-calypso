import type { Site, SiteOptions } from '@automattic/api-core';

export type AtomicRevivalStep = NonNullable< SiteOptions[ 'atomic_revival_step' ] >;

const ATOMIC_REVIVAL_STEPS: string[] = [
	'renew-plan',
	'activate-hosting',
	'restore-backup',
] satisfies AtomicRevivalStep[];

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
	return step && ATOMIC_REVIVAL_STEPS.includes( step ) ? step : null;
}

/**
 * Whether a dismissal counts only from after the site's revert, as wp-admin
 * and the generic reverted notice judge it: these steps are on the reverted
 * Simple site. Restore-backup reads the Atomic site's own key, where any stamp
 * counts.
 */
export function isDismissalDatedFromRevert(
	step: AtomicRevivalStep | null | undefined
): step is 'renew-plan' | 'activate-hosting' {
	return step === 'renew-plan' || step === 'activate-hosting';
}
