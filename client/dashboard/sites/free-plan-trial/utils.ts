import { getCalendarDaysUntil } from '../../utils/datetime';
import type { Purchase, Site } from '@automattic/api-core';

/** From this many days before the trial ends, the notice warns that the first charge is near. */
export const FREE_PLAN_TRIAL_ENDING_SOON_DAYS = 3;

/**
 * `started` from the first day of the trial, `ending-soon` in its last
 * `FREE_PLAN_TRIAL_ENDING_SOON_DAYS` days.
 */
export type FreePlanTrialStage = 'started' | 'ending-soon';

/**
 * Whether the site's plan is a free trial started from the Free plan. Always
 * false until the site object says which plans are trials.
 */
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function isSiteOnFreePlanTrial( site: Site ): boolean {
	return false;
}

/**
 * Which trial notice the plan purchase calls for, or null when the plan will
 * not renew on its own: once the trial is cancelled or its first charge has
 * failed, the plan-expiry notice speaks for it instead.
 */
export function getFreePlanTrialStage( purchase: Purchase ): FreePlanTrialStage | null {
	if ( ! purchase.is_auto_renew_enabled || purchase.is_past_expiry_date ) {
		return null;
	}
	const daysLeft = getCalendarDaysUntil( new Date( purchase.expiry_date ) );
	if ( daysLeft < 0 ) {
		return null;
	}
	return daysLeft <= FREE_PLAN_TRIAL_ENDING_SOON_DAYS ? 'ending-soon' : 'started';
}
