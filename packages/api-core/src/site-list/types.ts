import type { Site } from '../site';

export type FetchSiteType = 'atomic' | 'jetpack' | 'wpcom' | 'jetpack-full';

/**
 * This option is required to ensure consumers explicitly specify which types of sites they want.
 * The `all` option means fetching all types of sites.
 */
export type FetchSiteTypes = 'all' | FetchSiteType[];

export interface FetchSitesOptions {
	source?: string;
	site_visibility: 'all' | 'visible' | 'hidden' | 'deleted';
	include_a8c_owned: boolean;
	include_staging?: boolean;
}

export interface FetchPaginatedSitesOptions extends FetchSitesOptions {
	search?: string;
	plan?: string[];
	visibility?: string[];
	sort_field?: string;
	sort_direction?: string;
	page?: number;
	per_page?: number;
}

export interface FetchPaginatedSitesResponse {
	sites: Site[];
	total: number;
}

export interface FetchDashboardSiteFiltersParams {
	fields: ( keyof DashboardFilters )[];
}

export interface DashboardFilters {
	plan?: Array< { name: string; value: string; name_en: string } >;
}
