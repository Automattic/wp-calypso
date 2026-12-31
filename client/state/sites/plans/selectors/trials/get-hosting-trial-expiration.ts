import { PLAN_HOSTING_TRIAL_MONTHLY } from '@automattic/calypso-products';
import { SitePlanData } from 'calypso/state/sites/plans/types';
import { getCurrentPlan } from '../';
import type { AppState } from 'calypso/types';

/**
 * Checks if the plan is a hosting trial.
 * @param {SitePlanData} plan - Plan object
 * @returns {boolean} returns true if the plan is an migration trial
 */
function isHostingTrialPlan( plan: SitePlanData ): boolean {
	return plan.productSlug === PLAN_HOSTING_TRIAL_MONTHLY;
}

/**
 * Returns the expiration date of the hosting trial. If the trial is not active, returns null.
 * @param {AppState} state - Global state tree
 * @param {number} siteId - Site ID
 * @returns {Date|null} Expiration date of the trial, or null if the trial is not active or has no expiration date.
 */
export default function getHostingTrialExpiration( state: AppState, siteId: number ): Date | null {
	const currentPlan = getCurrentPlan( state, siteId );
	if ( ! currentPlan || ! isHostingTrialPlan( currentPlan as SitePlanData ) ) {
		return null;
	}

	return currentPlan.expiryDate ? new Date( currentPlan.expiryDate ) : null;
}
