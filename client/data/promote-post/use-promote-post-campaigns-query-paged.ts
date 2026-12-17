import { keepPreviousData, useInfiniteQuery } from '@tanstack/react-query';
import { requestDSPHandleErrors } from 'calypso/lib/promote-post';
import { SearchOptions } from 'calypso/my-sites/promote-post-i2/components/search-bar';
import { CampaignQueryResult } from './types';

type CampaignQueryOptions = {
	page?: number;
};

const getSearchOptionsQueryParams = ( searchOptions: SearchOptions ) => {
	const searchQueryParams: Record< string, string > = {};

	if ( searchOptions.search ) {
		searchQueryParams.title = searchOptions.search;
	}
	if ( searchOptions.filter ) {
		if ( searchOptions.filter.status && searchOptions.filter.status !== 'all' ) {
			searchQueryParams.status = searchOptions.filter.status;
		}
	}

	if ( searchOptions.order ) {
		searchQueryParams.order = searchOptions.order.order;
		searchQueryParams.order_by = searchOptions.order.orderBy;
	}

	return searchQueryParams;
};

const useCampaignsQueryPaged = (
	siteId: number,
	searchOptions: SearchOptions,
	queryOptions: CampaignQueryOptions = {}
) => {
	const searchQueryParams = getSearchOptionsQueryParams( searchOptions );

	return useInfiniteQuery( {
		queryKey: [ 'promote-post-campaigns', siteId, searchQueryParams ],
		queryFn: async ( { pageParam } ) => {
			const resultQuery = await requestDSPHandleErrors< CampaignQueryResult >(
				siteId,
				`/search/campaigns/site/${ siteId }`,
				'GET',
				{ page: pageParam, ...searchQueryParams }
			);

			const {
				campaigns,
				page,
				total_items,
				total_pages,
				campaigns_stats,
				tsp_eligible = false,
			} = resultQuery;

			const has_more_pages = page < total_pages;

			return {
				campaigns,
				has_more_pages,
				total_items,
				total_pages,
				campaigns_stats,
				page,
				tsp_eligible,
			};
		},
		...queryOptions,
		enabled: !! siteId,
		retryDelay: 3000,
		placeholderData: keepPreviousData,
		refetchOnWindowFocus: false,
		meta: {
			persist: false,
		},
		initialPageParam: 1,
		getNextPageParam: ( lastPage ) => {
			if ( lastPage.has_more_pages ) {
				return lastPage.page + 1;
			}
			return undefined;
		},
	} );
};

export default useCampaignsQueryPaged;
