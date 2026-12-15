import config from '@automattic/calypso-config';
import { useExperiment } from 'calypso/lib/explat';

export const FREE_PLAN_TRIAL_FLAG = 'plans/free-plan-trial';
export const FREE_PLAN_TRIAL_EXPERIMENT = 'calypso_free_plan_trial_202601';

/**
 * `null` is control: no trial offer. Any other value is the experiment's variation name.
 */
export type FreePlanTrialVariant = string | null;

/**
 * Whether to offer Free plan users a free trial of a paid plan, and in which variation.
 *
 * Callers decide eligibility (a Free plan user at a paywall). The assignment is only requested
 * for eligible users while the `plans/free-plan-trial` flag is on, so with the flag off this
 * returns control without asking ExPlat.
 */
export function useFreePlanTrialVariant( {
	isEligible,
}: {
	isEligible: boolean;
} ): [ isLoading: boolean, variant: FreePlanTrialVariant ] {
	const isRequested = isEligible && config.isEnabled( FREE_PLAN_TRIAL_FLAG );
	const [ isLoading, assignment ] = useExperiment( FREE_PLAN_TRIAL_EXPERIMENT, {
		isEligible: isRequested,
	} );

	if ( ! isRequested ) {
		return [ false, null ];
	}

	return [ isLoading, assignment?.variationName ?? null ];
}
