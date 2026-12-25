import { JOINED_SITE_FIELDS, JOINED_SITE_OPTIONS } from '../site';
import { withSafeAdminUrl } from '../site/safe-admin-url';
import { wpcom } from '../wpcom-fetcher';
import type { Site } from '../site';
import type {
	DashboardFilters,
	FetchDashboardSiteFiltersParams,
	FetchPaginatedSitesOptions,
	FetchPaginatedSitesResponse,
	FetchSiteTypes,
	FetchSitesOptions,
} from './types';

export async function fetchSites(
	site_types: FetchSiteTypes,
	{ source, site_visibility, include_a8c_owned, include_staging }: FetchSitesOptions
): Promise< Site[] > {
	const { sites } = await wpcom.req.get(
		{
			path: '/me/sites',
			apiVersion: '1.2',
		},
		{
			fields: JOINED_SITE_FIELDS,
			options: JOINED_SITE_OPTIONS,
			source,
			site_activity: 'active',
			site_visibility,
			include_a8c_owned,
			include_staging,
			include_domain_only: false,
			filters: site_types !== 'all' ? site_types.join( ',' ) : undefined,
		}
	);
	return sites.map( withSafeAdminUrl );
}

export async function fetchPaginatedSites(
	site_types: FetchSiteTypes,
	{
		source,
		site_visibility,
		include_a8c_owned,
		include_staging,
		search,
		plan,
		visibility,
		sort_field,
		sort_direction,
		page,
		per_page,
	}: FetchPaginatedSitesOptions
): Promise< FetchPaginatedSitesResponse > {
	const response: FetchPaginatedSitesResponse = await wpcom.req.get(
		{
			path: '/me/sites',
			apiVersion: '1.3',
		},
		{
			fields: JOINED_SITE_FIELDS,
			options: JOINED_SITE_OPTIONS,
			source,
			site_activity: 'active',
			site_visibility,
			include_a8c_owned,
			include_staging,
			include_domain_only: false,
			filters: site_types !== 'all' ? site_types.join( ',' ) : undefined,
			search,
			plan,
			visibility,
			sort_field,
			sort_direction,
			page,
			per_page,
		}
	);
	return { ...response, sites: response.sites.map( withSafeAdminUrl ) };
}

export async function fetchJetpackSiteUrls(): Promise< string[] > {
	const { sites } = await wpcom.req.get(
		{
			path: '/me/sites',
			apiVersion: '1.2',
		},
		{
			fields: 'jetpack,URL',
			site_visibility: 'all',
			include_domain_only: false,
			filters: 'jetpack',
		}
	);
	return ( sites as Pick< Site, 'jetpack' | 'URL' >[] )
		.filter( ( site ) => site.jetpack )
		.map( ( site ) => site.URL );
}

export async function fetchDashboardSiteFilters(
	site_types: FetchSiteTypes,
	fields: FetchDashboardSiteFiltersParams[ 'fields' ]
): Promise< DashboardFilters > {
	return wpcom.req.get(
		{ path: '/dashboard/site-filters', apiNamespace: 'wpcom/v2' },
		{
			fields,
			site_types: site_types !== 'all' ? site_types : undefined,
		}
	);
}
