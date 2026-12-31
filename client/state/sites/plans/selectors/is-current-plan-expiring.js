import { addDays, startOfDay } from 'date-fns';
import { getCurrentPlan } from 'calypso/state/sites/plans/selectors/get-current-plan';

export function isCurrentPlanExpiring( state, siteId ) {
	const currentPlan = getCurrentPlan( state, siteId );

	if ( ! currentPlan || ! currentPlan.expiryDate ) {
		return true;
	}

	return startOfDay( new Date( currentPlan.expiryDate ) ) < addDays( new Date(), 30 );
}
