import { PLAN_FREE } from '@automattic/calypso-products';
import { getLanguageSlugs } from '@automattic/i18n-utils';
import { useEffect, useRef } from 'react';
import { recordTracksEvent } from 'calypso/lib/analytics/tracks';

export function recordPreselectedPlan(
	flow: string,
	plan: string,
	previousPlan = window.history.state?.recordedPlan
) {
	try {
		window.history.replaceState( { ...window.history.state, recordedPlan: plan }, '' );
	} catch {
		// Browser history limits must never block signup.
	}

	if ( previousPlan === plan ) {
		return;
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
	flow: string,
	currentStepSlug: string
) {
	// Re-entering a domain after Back pushes a new history entry within the same signup.
	const recorded = useRef< string | undefined >( window.history.state?.recordedPlan );

	useEffect( () => {
		// A new signup can reuse the mounted flow. A locale alone also matches the step slot.
		if ( ! currentStepSlug || getLanguageSlugs().includes( currentStepSlug ) ) {
			recorded.current = undefined;
		}
	}, [ currentStepSlug ] );

	return ( plan: string ) => {
		recordPreselectedPlan( flow, plan, recorded.current );
		recorded.current = plan;
		return navigate( 'create-site', undefined, false );
	};
}
