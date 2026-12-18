import config, { isEnabled } from '@automattic/calypso-config';
import type { AgencyDashboardOptIn } from '@automattic/api-core';

// Both A4A clients call these, and their `Agency` types differ, so take only what's read.
type OptInAgency =
	{ billing_system?: string; dashboard_opt_in?: AgencyDashboardOptIn } | null | undefined;

function canUseNewAgencyDashboard( agency: OptInAgency ) {
	return isEnabled( 'a4a-dashboard-opt-in' ) && agency?.billing_system === 'billingdragon';
}

/**
 * Whether the agency uses the Multi-site Dashboard. Only agencies on Billing Dragon can.
 */
export function isOnNewAgencyDashboard( agency: OptInAgency ): boolean {
	const value = agency?.dashboard_opt_in?.value;
	return canUseNewAgencyDashboard( agency ) && ( value === 'opt-in' || value === 'forced-opt-in' );
}

/**
 * Whether the agency can switch dashboards itself. Forced values change only through support,
 * except for agencies the full rollout moved here, which can still switch back.
 */
export function canSwitchAgencyDashboard( agency: OptInAgency ): boolean {
	const optIn = agency?.dashboard_opt_in;
	const isLocked =
		optIn?.value === 'forced-opt-out' ||
		( optIn?.value === 'forced-opt-in' && optIn.source !== 'rollout' );
	return canUseNewAgencyDashboard( agency ) && ! isLocked;
}

/**
 * Whether the agency can open Agency > Classic dashboard. Agencies that support placed on the new
 * dashboard can't switch, but still use the page to send feedback.
 */
export function canOpenAgencyDashboardPage( agency: OptInAgency ): boolean {
	return canSwitchAgencyDashboard( agency ) || isOnNewAgencyDashboard( agency );
}

// Development and horizon keep every agency here, so the dashboard can be tested with any agency.
const ENVS_WITHOUT_PREVIOUS_DASHBOARD_REDIRECT = [
	'development',
	'dashboard-development',
	'dashboard-horizon',
];

/**
 * Whether the agency has to use the previous dashboard, because only agencies on Billing Dragon
 * can use the Multi-site Dashboard.
 */
export function needsPreviousAgencyDashboard( agency: OptInAgency ): boolean {
	if ( ENVS_WITHOUT_PREVIOUS_DASHBOARD_REDIRECT.includes( config( 'env_id' ) ) ) {
		return false;
	}

	return isEnabled( 'a4a-dashboard-opt-in' ) && !! agency && ! canUseNewAgencyDashboard( agency );
}
