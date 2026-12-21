import { queryClient } from '@automattic/api-queries';
import config from '@automattic/calypso-config';
import { loadExperimentAssignment } from 'calypso/lib/explat';
import { AUTH_QUERY_KEY } from '../../../app/auth';
import {
	FREE_PLAN_TRIAL_EXPERIMENT,
	FREE_PLAN_TRIAL_FLAG,
	FREE_PLAN_TRIAL_FORCE_TREATMENT_FLAG,
} from '../constants';
import { getFreePlanTrialEligibilityInput, isEligibleForFreePlanTrial } from './eligibility';
import type { Site, User } from '@automattic/api-core';

/**
 * Settle the experiment assignment before a page that offers the trial paints,
 * so the offer never pops in above the page. Only eligible users are assigned,
 * as `useFreePlanTrialOffer()` would do. Failures are swallowed: the offer
 * then stays hidden.
 */
export async function ensureFreePlanTrialOfferData( site: Site ): Promise< void > {
	const user = queryClient.getQueryData< User >( AUTH_QUERY_KEY );
	if (
		! user ||
		! config.isEnabled( FREE_PLAN_TRIAL_FLAG ) ||
		config.isEnabled( FREE_PLAN_TRIAL_FORCE_TREATMENT_FLAG ) ||
		! isEligibleForFreePlanTrial( getFreePlanTrialEligibilityInput( site, user ) )
	) {
		return;
	}
	await loadExperimentAssignment( FREE_PLAN_TRIAL_EXPERIMENT ).catch( () => undefined );
}
