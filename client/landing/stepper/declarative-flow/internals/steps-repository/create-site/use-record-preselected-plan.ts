import { useEffect } from 'react';
import { useQuery } from 'calypso/landing/stepper/hooks/use-query';
import { isPreselectedFreePlan } from 'calypso/landing/stepper/utils/preselected-plan';
import { recordTracksEvent } from 'calypso/lib/analytics/tracks';
import { getSignupPlanRecorded, setSignupPlanRecorded } from 'calypso/signup/storageUtils';
import type { MinimalRequestCartProduct } from '@automattic/shopping-cart';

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

	useEffect( () => {
		const isLinkPlanInCart = !! planCartItem && planCartItem.product_slug === query.get( 'plan' );

		if (
			getSignupPlanRecorded() ||
			! ( isLinkPlanInCart || isPreselectedFreePlan( query, flow ) )
		) {
			return;
		}

		setSignupPlanRecorded();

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
