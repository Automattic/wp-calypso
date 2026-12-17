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

/** From this many days before the trial ends, the notice warns that the first charge is near. */
export const FREE_PLAN_TRIAL_ENDING_SOON_DAYS = 3;
