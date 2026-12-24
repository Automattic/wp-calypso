import { userPreferenceQuery } from '@automattic/api-queries';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '../../../app/auth';
import { getFreePlanTrialEligibilityInput } from '../utils/eligibility';
import { useFreePlanTrialOffer } from './use-free-plan-trial-offer';
import type { Site } from '@automattic/api-core';

/**
 * Whether a page should offer the trial on this site: the user is in the
 * treatment and hasn't closed the offer. Pages settle the assignment in their
 * loader with `ensureFreePlanTrialOfferData()`, and the site route's loader
 * settles the preferences, so the answer is known on first render.
 */
export function useShouldShowFreePlanTrialOffer( site: Site ): boolean {
	const { user } = useAuth();
	const offer = useFreePlanTrialOffer( getFreePlanTrialEligibilityInput( site, user ) );
	const { data: dismissedAt } = useQuery( {
		...userPreferenceQuery( `free-plan-trial-offer-dismissed-${ site.ID }` ),
		enabled: offer.isEligible,
	} );

	return offer.variation === 'treatment' && ! offer.isLoading && ! dismissedAt;
}
