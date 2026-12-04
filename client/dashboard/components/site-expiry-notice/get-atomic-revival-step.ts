import type { Site, SiteOptions } from '@automattic/api-core';

export type AtomicRevivalStep = NonNullable< SiteOptions[ 'atomic_revival_step' ] >;

const ATOMIC_REVIVAL_STEPS: string[] = [
	'renew-plan',
	'activate-hosting',
	'restore-backup',
] satisfies AtomicRevivalStep[];

/**
 * The backend's revival step: null for none or an unknown value, undefined when
 * the backend doesn't send the option yet.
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
 * Whether only a dismissal made after the revert counts, as in wp-admin. These
 * steps run on the reverted Simple site. Restore-backup uses the Atomic site's
 * own key, where any dismissal counts.
 */
export function isDismissalDatedFromRevert(
	step: AtomicRevivalStep | null | undefined
): step is 'renew-plan' | 'activate-hosting' {
	return step === 'renew-plan' || step === 'activate-hosting';
}
