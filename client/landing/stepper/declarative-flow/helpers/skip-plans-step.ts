import { PLAN_FREE } from '@automattic/calypso-products';
import { useRef } from 'react';
import { recordTracksEvent } from 'calypso/lib/analytics/tracks';

export function recordPreselectedPlan( flow: string, plan: string ) {
	// Back and reload revisit the decision entry. A new signup has a fresh history entry.
	if ( window.history.state?.preselectedPlanRecorded ) {
		return;
	}

	try {
		window.history.replaceState( { ...window.history.state, preselectedPlanRecorded: true }, '' );
	} catch {
		// Browser history limits must never block signup.
	}

	if ( plan === PLAN_FREE ) {
		recordTracksEvent( 'calypso_signup_free_plan_select', { from_section: 'preselected', flow } );
	} else {
		recordTracksEvent( 'calypso_signup_plan_select', {
			product_slug: plan,
			from_section: 'preselected',
		} );
	}
}

export function useSkipPlansStep(
	navigate: ( step: 'create-site', data?: undefined, replace?: boolean ) => void,
	flow: string
) {
	// Re-entering a domain after Back pushes a new history entry within the same signup.
	const recorded = useRef( false );

	return ( plan: string ) => {
		if ( ! recorded.current ) {
			recordPreselectedPlan( flow, plan );
			recorded.current = true;
		}
		return navigate( 'create-site', undefined, false );
	};
}
