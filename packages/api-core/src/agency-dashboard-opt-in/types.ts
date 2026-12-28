export type AgencyDashboardOptInValue =
	'unset' | 'opt-in' | 'opt-out' | 'forced-opt-in' | 'forced-opt-out';

/** The values an agency owner can set themselves. */
export type AgencyDashboardOptInChoice = Extract< AgencyDashboardOptInValue, 'opt-in' | 'opt-out' >;

/**
 * Whether the agency has moved to the Multi-site Dashboard. `forced-*` values
 * are set by support only.
 */
export interface AgencyDashboardOptIn {
	value: AgencyDashboardOptInValue;
	/** ISO date of the last change; empty when never set. */
	updated_at: string;
	/** `rollout` when the full rollout moved the agency here. Cleared by any later change. */
	source?: 'rollout' | '';
}
