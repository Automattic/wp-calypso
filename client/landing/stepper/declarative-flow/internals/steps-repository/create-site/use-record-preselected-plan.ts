import { PLAN_FREE } from '@automattic/calypso-products';
import {
	NEW_HOSTED_SITE_FLOW,
	ONBOARDING_FLOW,
	useStepPersistedState,
} from '@automattic/onboarding';
import { useEffect } from 'react';
import { useQuery } from 'calypso/landing/stepper/hooks/use-query';
import { getPreselectedPlan } from 'calypso/landing/stepper/utils/preselected-plan';
import { recordTracksEvent } from 'calypso/lib/analytics/tracks';
import type { MinimalRequestCartProduct } from '@automattic/shopping-cart';

const ONE_DAY = 24 * 60 * 60 * 1000;

/**
 * Records the plan of a visit whose link named it, since only the plans step records a selection.
 * Runs at site creation, once a Free pick has settled on Free or on the paid plan a domain needs.
 */
export function useRecordPreselectedPlan(
	flow: string,
	planCartItem: MinimalRequestCartProduct | null | undefined,
	previousStep?: string
) {
	const query = useQuery();
	// Both flows clear this when a new signup starts, so retries don't record the plan again.
	const [ isRecorded, setIsRecorded ] = useStepPersistedState( 'plan-recorded', false, {
		storage: localStorage,
		TTL: ONE_DAY,
	} );

	useEffect( () => {
		if ( isRecorded || ( flow !== ONBOARDING_FLOW && flow !== NEW_HOSTED_SITE_FLOW ) ) {
			return;
		}

		const preselectedPlan = query.has( 'plan' ) && getPreselectedPlan( query, flow );
		if ( ! preselectedPlan || ( ! planCartItem && preselectedPlan !== PLAN_FREE ) ) {
			return;
		}

		setIsRecorded( true );

		// The plans step already recorded its own selection.
		if ( previousStep === 'plans' ) {
			return;
		}

		if ( planCartItem ) {
			recordTracksEvent( 'calypso_signup_plan_select', {
				product_slug: planCartItem.product_slug,
				from_section: 'preselected',
			} );
		} else {
			recordTracksEvent( 'calypso_signup_free_plan_select', {
				from_section: 'preselected',
				flow,
			} );
		}
		// eslint-disable-next-line react-hooks/exhaustive-deps -- Only what the step opened with counts.
	}, [] );
}
