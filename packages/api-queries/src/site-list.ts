import {
	SITE_FIELDS,
	SITE_OPTIONS,
	fetchDashboardSiteFilters,
	fetchPaginatedSites,
	fetchSites,
} from '@automattic/api-core';
import { queryOptions } from '@tanstack/react-query';
import type {
	FetchDashboardSiteFiltersParams,
	FetchPaginatedSitesOptions,
	FetchSiteTypes,
	FetchSitesOptions,
} from '@automattic/api-core';

export const sitesQueryKey = [ 'sites', SITE_FIELDS, SITE_OPTIONS ];

export const sitesQuery = (
	siteFilters: FetchSiteTypes = 'all',
	fetchSitesOptions: FetchSitesOptions = { site_visibility: 'visible', include_a8c_owned: false }
) => {
	const { source, ...fetchSitesOptionsKey } = fetchSitesOptions;
	return queryOptions( {
		queryKey: [ ...sitesQueryKey, siteFilters, fetchSitesOptionsKey ],
		queryFn: () => fetchSites( siteFilters, fetchSitesOptions ),
	} );
};

export const paginatedSitesQuery = (
	siteFilters: FetchSiteTypes,
	fetchSitesOptions: FetchPaginatedSitesOptions = {
		site_visibility: 'visible',
		include_a8c_owned: false,
	}
) => {
	const { source, ...fetchSitesOptionsKey } = fetchSitesOptions;
	return queryOptions( {
		queryKey: [ ...sitesQueryKey, 'paginated', siteFilters, fetchSitesOptionsKey ],
		queryFn: () => fetchPaginatedSites( siteFilters, fetchSitesOptions ),
	} );
};

export const hasDeletedSitesQuery = () =>
	queryOptions( {
		...paginatedSitesQuery( 'all', {
			site_visibility: 'deleted',
			include_a8c_owned: false,
			per_page: 1,
		} ),
		select: ( data ) => data.total > 0,
	} );

export const dashboardSiteFiltersQuery = (
	siteTypes: FetchSiteTypes,
	fields: FetchDashboardSiteFiltersParams[ 'fields' ]
) =>
	queryOptions( {
		queryKey: [ 'dashboard-site-filters', siteTypes, fields ],
		queryFn: () => fetchDashboardSiteFilters( siteTypes, fields ),
	} );
