/**
 * An agency's lead matching preferences, grouped the way
 * GET and PUT /wpcom/v2/agency/$agencyId/lead-matching exchange them.
 */
export interface AgencyLeadMatchingProfile {
	contact?: {
		phone?: string;
		booking_link?: string;
	};
	availability: {
		accepting_work: boolean | null;
		lead_eligibility: string | null;
		profile_v2_complete: boolean | null;
	};
	geography_and_language: {
		supported_regions: string[];
		global_remote: boolean | null;
		supported_languages: string[];
	};
	business_fit: {
		supported_business_types: string[];
		ideal_business_types: string[];
		supported_company_sizes: string[];
	};
	platform_and_hosting: {
		supported_hosting_environments: string[];
		migration_platforms: string[];
		can_recommend_better_hosting: boolean | null;
	};
	ecommerce: {
		supports_ecommerce_projects: boolean;
		ecommerce_focus: boolean | null;
		supported_complexity_flags: string[];
	};
	project_types: {
		supported_project_types: string[];
		accepts_small_fixes: boolean | null;
	};
	service_and_budget: {
		max_service_level: string;
		supported_budget_bands: string[];
		minimum_budget_band: string;
	};
	timing: {
		supported_start_timings: string[];
		supports_hard_deadlines: boolean | null;
	};
	delivery_model: {
		supported_decision_processes: string[];
		offers_care_plans: boolean | null;
		trains_clients: boolean | null;
		works_with_internal_technical_teams: boolean | null;
		requires_maintenance_plan: boolean | null;
	};
}

export interface AgencyLeadMatchingSyncState {
	status?: string;
	last_synced_at?: string | null;
	error?: string | null;
}

export interface AgencyLeadMatchingResponse {
	agency_id: number;
	lead_matching_profile: AgencyLeadMatchingProfile | null;
	ignored_contact_fields?: Array< 'phone' | 'booking_link' >;
	sync?: AgencyLeadMatchingSyncState;
}
