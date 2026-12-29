import { wpcom } from '../wpcom-fetcher';
import { withSafeAdminUrl } from './safe-admin-url';
import type { Site } from './types';

export interface FetchSiteOptions {
	force?: 'wpcom';
}

export const SITE_FIELDS = [
	'ID',
	'slug',
	'URL',
	'name',
	'icon',
	'subscribers_count',
	'plan',
	'capabilities',
	'is_a4a_client',
	'is_a4a_dev_site',
	'is_a8c',
	'is_deleted',
	'is_coming_soon',
	'is_private',
	'is_wpcom_atomic',
	'is_wpcom_staging_site',
	'hosting_provider_guess',
	'lang',
	'launch_status',
	'site_migration',
	'site_owner',
	'options',
	'jetpack',
	'jetpack_connection',
	'jetpack_holiday_snow_enabled',
	'jetpack_modules',
	'was_ecommerce_trial',
	'was_migration_trial',
	'was_hosting_trial',
	'was_upgraded_from_trial',
	'is_multisite',
	'big_sky_enabled',
	'atomic_email_block',
];

export const JOINED_SITE_FIELDS = SITE_FIELDS.join( ',' );

export const SITE_OPTIONS = [
	'admin_url',
	'apm_enabled',
	'created_at',
	'unmapped_url',
	'is_difm_lite_in_progress',
	'difm_lite_site_options',
	'is_gating_business_q1',
	'is_legacy_gating_site',
	'is_domain_only',
	'is_mapped_domain',
	'is_redirect',
	'is_wpforteams_site',
	'jetpack_connection_active_plugins',
	'jetpack_recovery_mode_status',
	'jetpack_sso_require_two_step',
	'jetpack_version',
	'migration_source_site_domain',
	'p2_hub_blog_id',
	'php_version',
	'site_creation_flow',
	'site_intent',
	'software_version',
	'updated_at',
	'woocommerce_is_active',
	'wpcom_admin_interface',
	'wpcom_ai_launchpad_enabled',
	'wpcom_ai_launchpad_dismissed',
	'wpcom_ai_launchpad_completed',
	'wpcom_ai_launchpad_no_guidance',
	'wpcom_production_blog_id',
];

export const JOINED_SITE_OPTIONS = SITE_OPTIONS.join( ',' );

export async function fetchSite(
	siteIdOrSlug: number | string,
	options: FetchSiteOptions = {}
): Promise< Site > {
	const site: Site = await wpcom.req.get(
		{ path: `/sites/${ siteIdOrSlug }` },
		{ ...options, fields: JOINED_SITE_FIELDS, options: JOINED_SITE_OPTIONS }
	);
	return withSafeAdminUrl( site );
}
