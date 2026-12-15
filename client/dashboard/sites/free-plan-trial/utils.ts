import { queryClient } from '@automattic/api-queries';
import config from '@automattic/calypso-config';
import { addQueryArgs } from '@wordpress/url';
import { loadExperimentAssignment } from 'calypso/lib/explat';
import { AUTH_QUERY_KEY } from '../../app/auth';
import { getCurrentDashboard } from '../../app/routing';
import { getCalendarDaysUntil } from '../../utils/datetime';
import { redirectToDashboardLink, wpcomLink } from '../../utils/link';
import type { Purchase, Site, User } from '@automattic/api-core';

export const FREE_PLAN_TRIAL_FLAG = 'plans/free-plan-trial';

/**
 * A QA flag that puts an eligible user in the treatment without an ExPlat
 * assignment. Turn it on with `?flags=plans/free-plan-trial-force-treatment`,
 * which Calypso honours only for Automatticians.
 */
export const FREE_PLAN_TRIAL_FORCE_TREATMENT_FLAG = 'plans/free-plan-trial-force-treatment';

/** Placeholder until the experiment is set up in ExPlat. */
export const FREE_PLAN_TRIAL_EXPERIMENT = 'calypso_free_plan_trial_202601';

export const FREE_PLAN_TRIAL_TREATMENT = 'treatment';

/** How long the trial lasts, until the trial products say so themselves. */
export const FREE_PLAN_TRIAL_DAYS = 14;

/** The experiment offers the trial to new accounts only. */
export const FREE_PLAN_TRIAL_MAX_ACCOUNT_AGE_DAYS = 30;

const MS_PER_DAY = 24 * 60 * 60 * 1000;

/**
 * Plain values rather than a site object, so callers holding either the redux
 * site model or the api-core one can use it. Each key is required so a caller
 * can't leave one out by mistake; pass the value even while it is `undefined`,
 * which is ineligible.
 */
export interface FreePlanTrialEligibilityInput {
	isFreePlan: boolean | undefined;
	canManageSite: boolean | undefined;
	/** An agency builds an A4A dev site for a client, so the offer does not apply. */
	isA4ADevSite: boolean | undefined;
	isStagingSite: boolean | undefined;
	/** The site already had a trial, such as a migration or Commerce trial. */
	hadTrial: boolean | undefined;
	/** When the user's account was created, as `/me` returns it. */
	accountCreatedAt: string | undefined;
}

export interface FreePlanTrialOffer {
	isEligible: boolean;
	isLoading: boolean;
	/** `control` shows no offer. */
	variation: 'control' | typeof FREE_PLAN_TRIAL_TREATMENT;
}

/**
 * Whether the user may be offered a trial on this site: a new account managing
 * a Free plan site that never had a trial. Whether they see it is up to the
 * experiment.
 */
export function isEligibleForFreePlanTrial(
	{
		isFreePlan,
		canManageSite,
		isA4ADevSite,
		isStagingSite,
		hadTrial,
		accountCreatedAt,
	}: FreePlanTrialEligibilityInput,
	now: number = Date.now()
): boolean {
	if (
		isFreePlan !== true ||
		canManageSite !== true ||
		isA4ADevSite !== false ||
		isStagingSite !== false ||
		hadTrial !== false ||
		! accountCreatedAt
	) {
		return false;
	}
	const createdAt = Date.parse( accountCreatedAt );
	return (
		! Number.isNaN( createdAt ) &&
		now - createdAt <= FREE_PLAN_TRIAL_MAX_ACCOUNT_AGE_DAYS * MS_PER_DAY
	);
}

/**
 * The eligibility input for a Dashboard site and the signed-in user.
 */
export function getFreePlanTrialEligibilityInput(
	site: Site,
	user: Pick< User, 'date' >
): FreePlanTrialEligibilityInput {
	return {
		isFreePlan: site.plan?.is_free,
		canManageSite: site.capabilities?.manage_options,
		isA4ADevSite: site.is_a4a_dev_site,
		isStagingSite: site.is_wpcom_staging_site,
		hadTrial: site.was_migration_trial || site.was_hosting_trial || site.was_ecommerce_trial,
		accountCreatedAt: user.date,
	};
}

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

/**
 * Where "Start free trial" goes: the plans step with only the plans a trial
 * covers, then checkout. Leaving the plans step or finishing checkout returns
 * to `returnTo`, by default the page that offered the trial. `surface` names
 * that page and is recorded as the purchase's source.
 */
export function getFreePlanTrialUrl( {
	siteSlug,
	surface,
	returnTo = redirectToDashboardLink(),
}: {
	siteSlug: string;
	surface: string;
	returnTo?: string;
} ): string {
	return addQueryArgs( wpcomLink( '/setup/plan-upgrade' ), {
		siteSlug,
		hide_free_plan: '1',
		hide_enterprise_plan: '1',
		source: `free-plan-trial-${ surface }`,
		cancel_to: returnTo,
		redirect_to: returnTo,
		dashboard: getCurrentDashboard(),
	} );
}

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
