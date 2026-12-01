export interface JetpackRecoverySessionError {
	kind: string;
	slug: string;
	version?: string;
	errno: number;
	message: string;
	file: string;
	line: number;
}

interface SitePlan {
	product_id: number;
	product_slug: string;
	product_name?: string;
	product_name_short: string;
	product_name_en: string;
	expired: boolean;
	is_free: boolean;

	/**
	 * Whether the current user owns the plan's subscription, which is not the
	 * same as owning the site: only the subscriber can renew it.
	 */
	user_is_owner?: boolean;
	license_key?: string;
	billing_period?: 'Yearly' | 'Monthly';
	features: {
		active: string[];
	};
}

export interface SiteCapabilities {
	manage_options: boolean;
	update_plugins: boolean;
	view_stats: boolean;
}

interface DifmLiteSiteOptions {
	is_website_content_submitted?: boolean;
}

export interface SiteOptions {
	admin_url: string;
	apm_enabled?: boolean;
	/**
	 * The step of My Home's revival flow the site is on after the automatic
	 * revert that follows an expired plan, or null when it shows none. Decided
	 * server-side; null for anyone but a site administrator.
	 */
	atomic_revival_step?: 'renew-plan' | 'activate-hosting' | 'restore-backup' | null;
	created_at?: string;
	difm_lite_site_options?: DifmLiteSiteOptions;
	is_domain_only?: boolean;
	is_mapped_domain?: boolean;
	is_redirect?: boolean;
	is_difm_lite_in_progress?: boolean;
	is_gating_business_q1?: boolean;
	/** Whether a plan change would move the site off the pre-2026 feature gating. */
	is_legacy_gating_site?: boolean;
	is_wpforteams_site?: boolean;
	/** Slugs of the active plugins that use the Jetpack connection, e.g. `jetpack-backup`. */
	jetpack_connection_active_plugins?: string[];
	jetpack_recovery_mode_status?: {
		recovery_mode_email_last_sent?: number;
		recovery_session_entered_at?: number;
		recovery_session_exited_at?: number;
		recovery_session_errors?: JetpackRecoverySessionError[];
	} | null;
	jetpack_sso_require_two_step?: boolean;
	jetpack_version?: string;
	migration_source_site_domain?: string;
	p2_hub_blog_id?: number;
	site_creation_flow?: string;
	site_intent?: string;
	software_version: string;
	updated_at?: string;
	unmapped_url?: string;
	wordads?: boolean;
	woocommerce_is_active?: boolean;
	wpcom_admin_interface?: string;
	wpcom_ai_launchpad_enabled?: boolean;
	wpcom_ai_launchpad_dismissed?: boolean;
	wpcom_ai_launchpad_completed?: boolean;
	wpcom_ai_launchpad_no_guidance?: boolean;
	wpcom_production_blog_id?: number;
	wpcom_staging_blog_ids?: number[];
	import_engine?: string | null;
}

/**
 * Outgoing email block on a WordPress.com on Atomic site, as reported by the
 * site endpoint. `null`/absent means the site can send. `status` is always
 * `blocked` today; the field exists so an at-risk state can be added later
 * without changing the shape.
 */
export interface AtomicEmailBlock {
	status: 'blocked';
	reason: string;
	expires_on: string;
}

export interface Site {
	ID: number;
	slug: string;
	name: string;
	URL: string;
	icon?: {
		img: string;
		ico: string;
	};
	plan?: SitePlan;
	capabilities?: SiteCapabilities;
	feed_ID: number;
	feed_URL: string;
	subscribers_count: number;
	options?: SiteOptions; // Can be undefined for deleted sites.
	/** Connected to an agency through the Automattic for Agencies client plugin. */
	is_a4a_client?: boolean;
	is_a4a_dev_site: boolean;
	is_a8c: boolean;
	is_deleted: boolean;
	is_coming_soon: boolean;
	is_private: boolean;
	is_wpcom_atomic: boolean;
	is_wpcom_staging_site: boolean;
	is_vip: boolean;
	lang: string;
	launch_status: string | boolean;
	site_migration: {
		type?: 'wordpress' | 'assisted' | 'assisted-wordpress' | 'static-import';
		status_v2?: 'pending' | 'started' | 'in_progress' | 'completed';
		source_domain?: string;
		completed_at?: number | null; // Unix timestamp (seconds)
		migration_status?: string;
		in_progress: boolean;
		is_complete: boolean;
	};
	site_owner: number;
	jetpack: boolean;
	jetpack_connection: boolean;
	jetpack_modules: string[] | null;
	hosting_provider_guess?: string;
	was_ecommerce_trial: boolean;
	was_migration_trial: boolean;
	was_hosting_trial: boolean;
	was_upgraded_from_trial: boolean;
	is_multisite?: boolean;
	/** Present when requested via SITE_FIELDS; indicates Big Sky / AI builder availability. */
	big_sky_enabled?: boolean;
	atomic_email_block?: AtomicEmailBlock | null;

	// Injected local properties
	__inaccessible_jetpack_error?: Error;
}
