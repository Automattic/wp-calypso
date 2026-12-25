import type { AgencyDashboardOptIn } from '../agency-dashboard-opt-in/types';

export type AgencyTierId =
	| 'emerging-partner'
	| 'agency-partner'
	| 'pro-agency-partner'
	| 'vip-pro-agency-partner'
	| 'premier-partner';

export type AgencyTierStatus = 'early_access' | 'tier_protected';

export type AgencyApprovalStatus = 'pending' | 'approved' | 'rejected';

export interface AgencyTier {
	id?: AgencyTierId;
	label?: string;
	features?: string[];
	status?: AgencyTierStatus;
}

/**
 * Agency user capabilities, following the `a4a_<action>_<resource>` convention.
 * Used to declare per-route access requirements in the dashboard router.
 */
export type AgencyCapability =
	| 'a4a_read_managed_sites'
	| 'a4a_read_reports'
	| 'a4a_edit_reports'
	| 'a4a_read_marketplace'
	| 'a4a_read_referrals'
	| 'a4a_read_migrations'
	| 'a4a_read_partner_directory'
	| 'a4a_read_agency_tier'
	| 'a4a_read_users'
	| 'a4a_read_learn'
	| 'a4a_read_amplify'
	| 'a4a_read_exclusive_offers'
	| 'a4a_jetpack_licensing'
	| 'a4a_edit_user_invites'
	| 'a4a_remove_users'
	| 'a4a_revoke_licenses'
	| 'a4a_remove_payment_methods'
	| 'a4a_remove_managed_sites';

export type AgencyPartnerDirectorySlug =
	'wordpress' | 'jetpack' | 'woocommerce' | 'pressable' | 'vip';

export type AgencyPartnerDirectoryEntryStatus = 'pending' | 'approved' | 'rejected' | 'closed';

export interface AgencyPartnerDirectoryEntry {
	status?: AgencyPartnerDirectoryEntryStatus;
	directory: AgencyPartnerDirectorySlug;
	urls: string[];
	note: string;
	is_published?: boolean;
}

export interface AgencyPartnerDirectoryApplication {
	status?: 'pending' | 'in-progress' | 'completed';
	directories: AgencyPartnerDirectoryEntry[];
	feedback_url: string;
	is_published?: boolean;
}

export interface AgencyProfile {
	company_details: {
		name: string;
		email: string;
		website: string;
		bio_description: string;
		logo_url: string;
		landing_page_url: string;
		country: string;
	};
	listing_details: {
		is_available: boolean;
		is_global: boolean;
		industries: string[];
		services: string[];
		products: string[];
		languages_spoken: string[];
	};
	budget_details: {
		budget_lower_range: string;
		budget_upper_range: string;
		has_hourly_rate: boolean;
		hourly_rate_value: string;
	};
	partner_directory_application: AgencyPartnerDirectoryApplication | null;
}

/**
 * Body of PUT /wpcom/v2/agency/$agencyId/profile.
 */
export interface AgencyProfileUpdate {
	profile_company_name: string;
	profile_company_email: string;
	profile_company_website: string;
	profile_company_bio_description: string;
	profile_company_logo_url: string;
	profile_company_landing_page_url: string;
	profile_company_country: string;
	profile_listing_is_global: boolean;
	profile_listing_is_available: boolean;
	profile_listing_industries: string[];
	profile_listing_languages_spoken: string[];
	profile_listing_services: string[];
	profile_listing_products: string[];
	profile_budget_budget_lower_range: string;
}

/**
 * A single agency, as returned by GET /wpcom/v2/agency. Only the fields
 * consumed by the dashboard are modeled here.
 */
export interface Agency {
	id: number;
	name: string;
	url: string;
	tier?: AgencyTier;
	influenced_revenue?: number;
	approval_status?: AgencyApprovalStatus | '';
	/** False while an unpaid invoice or a missing payment method blocks new licenses. */
	can_issue_licenses?: boolean;
	profile?: AgencyProfile;
	/** The logo the agency last uploaded for a referral email. */
	referrals_logo?: string | null;
	partner_directory?: {
		allowed: boolean;
		directories: AgencyPartnerDirectorySlug[];
	};
	amplify?: {
		allowed: boolean;
	};
	signup_meta?: {
		/** The site count band chosen at signup, e.g. '1-5'. */
		number_sites?: string;
	};
	created_at: string;
	billing_system?: 'billingdragon' | 'legacy';
	user?: {
		capabilities: string[];
		role?: 'a4a_administrator' | 'a4a_manager';
	};
	third_party?: null | {
		pressable?: null | {
			pressable_id?: number;
			/** Null for a regular Pressable plan not bought through the A4A marketplace. */
			a4a_id?: string | null;
			usage?: null | AgencyPressableUsage;
			titan_usage?: null | AgencyPressableTitanUsage;
		};
	};
	notifications?: AgencyNotification[];
	payment_notice?: AgencyPaymentNotice | null;
	/** The partner manager the agency's HubSpot record assigns; null when none is assigned. */
	partner_manager?: AgencyPartnerManager | null;
	dashboard_opt_in?: AgencyDashboardOptIn;
}

export interface AgencyPaymentNotice {
	state: 'card_expiry' | 'renewal_failure';
	severity: 'warning' | 'error';
	title?: string;
	content?: string;
	/** Older name for the primary action, still sent alongside it. */
	action_label?: string;
	action_url?: string;
	primary_action_label?: string;
	primary_action_url?: string;
	secondary_action_label?: string;
	secondary_action_url?: string;
	can_current_user_manage_payment_method?: boolean;
}

export interface AgencyPartnerManager {
	name: string;
	avatar_url?: string | null;
}

export interface AgencyPressableUsage {
	storage_gb?: number;
	visits_count?: number;
	sites_count?: number;
	start_date?: string;
	end_date?: string;
}

export interface AgencyPressableTitanOrder {
	domain: string;
	status: string;
	billable_inboxes: number;
	trial_end_at: string | null;
}

export interface AgencyPressableTitanUsage {
	orders?: AgencyPressableTitanOrder[];
}

export interface AgencyNotification {
	timestamp: number;
	reference: string;
}

/**
 * Response from GET /wpcom/v2/agency.
 * Either an array of agencies (agency user) or a client-user payload.
 */
export type AgencyApiResponse = Agency[] | { is_client_user: boolean; billing_type?: string };

/**
 * Response from GET /wpcom/v2/agency/stats. Public, program-wide counts.
 */
export interface AgencyProgramStats {
	active_agencies: number;
}
