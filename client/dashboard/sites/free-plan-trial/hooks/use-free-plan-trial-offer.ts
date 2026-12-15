import config from '@automattic/calypso-config';
import { useExperiment } from 'calypso/lib/explat';
import {
	FREE_PLAN_TRIAL_EXPERIMENT,
	FREE_PLAN_TRIAL_FLAG,
	FREE_PLAN_TRIAL_FORCE_TREATMENT_FLAG,
	FREE_PLAN_TRIAL_TREATMENT,
} from '../constants';
import { isEligibleForFreePlanTrial } from '../utils/eligibility';
import type { FreePlanTrialEligibilityInput, FreePlanTrialOffer } from '../utils/eligibility';

/**
 * Whether to offer the user a free trial on this site. The assignment is only
 * requested for eligible users while the `plans/free-plan-trial` flag is on, so
 * with the flag off this returns control without asking ExPlat.
 */
export function useFreePlanTrialOffer( input: FreePlanTrialEligibilityInput ): FreePlanTrialOffer {
	const isEligible =
		config.isEnabled( FREE_PLAN_TRIAL_FLAG ) && isEligibleForFreePlanTrial( input );
	const isForcedTreatment = isEligible && config.isEnabled( FREE_PLAN_TRIAL_FORCE_TREATMENT_FLAG );

	// Always call the hook. Keep ineligible users and forced testers out of the experiment.
	const [ isLoading, assignment ] = useExperiment( FREE_PLAN_TRIAL_EXPERIMENT, {
		isEligible: isEligible && ! isForcedTreatment,
	} );

	if ( ! isEligible ) {
		return { isEligible, isLoading: false, variation: 'control' };
	}

	if ( isForcedTreatment ) {
		return { isEligible, isLoading: false, variation: FREE_PLAN_TRIAL_TREATMENT };
	}

	return {
		isEligible,
		isLoading,
		variation:
			assignment?.variationName === FREE_PLAN_TRIAL_TREATMENT
				? FREE_PLAN_TRIAL_TREATMENT
				: 'control',
	};
}
