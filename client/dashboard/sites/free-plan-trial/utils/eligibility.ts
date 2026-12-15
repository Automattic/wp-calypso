import { FREE_PLAN_TRIAL_MAX_ACCOUNT_AGE_DAYS, FREE_PLAN_TRIAL_TREATMENT } from '../constants';
import type { Site, User } from '@automattic/api-core';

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
