export interface AgencySiteWithPlugin {
	id: number;
	url: string;
	state: string;
	blog_id: number;
}

/**
 * A WordPress.com site an agency has paid for but not yet provisioned. Callers
 * only count the ones whose Atomic feature is still pending and already has a
 * license key attached; the rest cannot be set up yet.
 */
export interface AgencyPendingSite {
	id: number;
	features: {
		wpcom_atomic?: {
			state: string;
			license_key: string;
		};
	};
}

/** The `/agency/{id}/sites` POST response for a single imported site. */
export interface CreateAgencySiteResponse {
	success: boolean;
}

export interface ProvisionAgencySiteParams {
	id: number;
	site_name?: string;
	php_version?: string;
	primary_data_center?: string;
	is_fully_managed_agency_site?: boolean;
}

/**
 * Whether a `.wordpress.com` address is free for the agency to claim.
 */
export interface AgencySiteAddressValidation {
	valid: boolean;
}

/**
 * A free development site is created outright rather than provisioned against a
 * site the agency already paid for, so there is no pending record to name here.
 */
export interface ProvisionAgencyDevSiteParams {
	site_name?: string;
	php_version?: string;
	primary_data_center?: string;
	is_fully_managed_agency_site?: boolean;
	/** A static-site import the server delivers onto the dev site once it exists. Owner only. */
	import_session_id?: string;
}

/** The `/agency/{id}/sites/provision-dev-site` response, narrowed to the site it created. */
export interface ProvisionAgencyDevSiteResponse {
	site: {
		id: number;
		title: string;
		url: string;
	};
}

/**
 * The free development license behind one of the agency's development sites,
 * from GET /agency/license/dev-site. Referring the site passes it to the client.
 */
export interface AgencyDevSiteLicense {
	a4a_site_id: number;
	license_id: number;
	product_id: number;
	site_url: string;
}

export interface AgencySite {
	blog_id: number;
	a4a_site_id?: number;
	a4a_is_dev_site?: boolean;
	// Server-side markers on the site profile. `jetpack-manage-url-only-site` and
	// `migration-in-process` gate which actions the agency can take on a site.
	sticker?: string[];
	is_connection_healthy?: boolean;
	url: string;
	blogname?: string;
	url_with_scheme?: string;
	has_backup?: boolean;
	has_scan?: boolean;
	jetpack_boost_scores?: {
		overall: number;
	};
	site_color?: string;
	icon?: {
		img: string;
		ico: string;
	};
	php_version?: string;
	wordpress_version?: string;
	hosting_provider_guess?: string;
	is_atomic?: boolean;
	is_simple?: boolean;
}

export interface FetchAgencySitesOptions {
	search?: string;
	sort_field?: 'url';
	sort_direction?: 'asc' | 'desc';
	page?: number;
	per_page?: number;
	not_multisite?: boolean;
}

export interface FetchAgencySitesResponse {
	sites: AgencySite[];
	total: number;
	per_page?: number;
}
