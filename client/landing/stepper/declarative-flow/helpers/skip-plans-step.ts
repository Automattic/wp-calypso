import { PLAN_FREE } from '@automattic/calypso-products';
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

export function skipPlansStep(
	navigate: ( step: 'create-site', data?: undefined, replace?: boolean ) => void,
	flow: string,
	plan: string
) {
	recordPreselectedPlan( flow, plan );
	return navigate( 'create-site', undefined, false );
}
