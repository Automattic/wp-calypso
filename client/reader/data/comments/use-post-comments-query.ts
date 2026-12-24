import { fetchSitePostReplies } from '@automattic/api-core';
import { siteCommentsInfiniteQuery } from '@automattic/api-queries';
import { useInfiniteQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';
import { isCommentsApiDisabledError, setCommentsApiDisabled } from './api-disabled';
import { mergeNewerCommentsIntoNewestPage } from './cache';
import type { SitePostRepliesResponse } from '@automattic/api-core';
import type { SiteCommentsPageParam } from '@automattic/api-queries';
import type { InfiniteData } from '@tanstack/react-query';

type PostCommentsData = InfiniteData< SitePostRepliesResponse, SiteCommentsPageParam >;

// The page size `siteCommentsInfiniteQuery` and the replies endpoint use when none is given.
const DEFAULT_PAGE_SIZE = 50;

type UsePostCommentsQueryParams = {
	siteId?: number;
	postId?: number;
	status?: string;
	number?: number;
};

export type UseCommentsOptions = {
	enabled?: boolean;
	retry?: boolean | number;
	staleTime?: number;
	refetchOnWindowFocus?: boolean;
};

const getQueryOptions = ( {
	siteId,
	postId,
	status = 'approved',
	number,
}: UsePostCommentsQueryParams ) =>
	siteCommentsInfiniteQuery( {
		siteId: siteId ?? 0,
		postId: postId ?? 0,
		status,
		number,
	} );

export const usePostCommentsQuery = (
	params: UsePostCommentsQueryParams,
	{ enabled = true, retry = false, ...options }: UseCommentsOptions = {}
) => {
	const { siteId, postId } = params;
	const queryClient = useQueryClient();
	const queryOptions = getQueryOptions( params );

	return useInfiniteQuery( {
		...queryOptions,
		...options,
		queryFn: async ( context ) => {
			try {
				return await queryOptions.queryFn!( context );
			} catch ( error ) {
				if ( siteId && isCommentsApiDisabledError( error ) ) {
					setCommentsApiDisabled( queryClient, siteId );
				}
				throw error;
			}
		},
		enabled: Boolean( enabled && siteId && postId ),
		retry,
	} );
};

/**
 * Returns a function that fetches comments newer than the loaded thread and merges them
 * into its newest page.
 *
 * This deliberately doesn't use `fetchPreviousPage`, which would add each poll's result as
 * the first page. `useComments` reads the thread's total from the first page, and a refetch
 * starts from it and stops after a short page, so an empty poll would drop every older page.
 */
export const useFetchNewerPostComments = ( params: UsePostCommentsQueryParams ) => {
	const { siteId, postId, status = 'approved', number } = params;
	const queryClient = useQueryClient();

	return useCallback( async () => {
		const queryOptions = getQueryOptions( { siteId, postId, status, number } );
		// A page fetch in flight writes back the pages it read when it started, which would drop
		// comments merged in the meantime, so read and merge only once it has settled.
		const pageFetchInFlight = () => {
			const query = queryClient
				.getQueryCache()
				.find( { queryKey: queryOptions.queryKey, exact: true } );
			return query?.state.fetchStatus === 'fetching'
				? query.promise?.catch( () => undefined )
				: undefined;
		};

		const waitForPageFetches = async () => {
			let pageFetch;
			while ( ( pageFetch = pageFetchInFlight() ) ) {
				await pageFetch;
			}
		};
		const getData = () => queryClient.getQueryData< PostCommentsData >( queryOptions.queryKey );

		// A cache write during the request, such as a refetch, may already hold what it returns,
		// so counting it into the total again would inflate it: ask again from the new data.
		for ( let attempt = 0; attempt < 3; attempt++ ) {
			await waitForPageFetches();
			const data = getData();
			const pageParam =
				data?.pages.length &&
				queryOptions.getPreviousPageParam?.(
					data.pages[ 0 ],
					data.pages,
					data.pageParams[ 0 ],
					data.pageParams
				);

			if ( ! siteId || ! postId || ! pageParam ) {
				return { data, newComments: [] };
			}

			try {
				const page = await fetchSitePostReplies( {
					siteId,
					postId,
					status,
					number,
					order: 'ASC',
					after: pageParam.after,
					offset: pageParam.offset,
				} );
				await waitForPageFetches();
				if ( getData() !== data ) {
					continue;
				}
				const newComments = mergeNewerCommentsIntoNewestPage(
					queryClient,
					queryOptions.queryKey,
					page,
					number ?? DEFAULT_PAGE_SIZE
				);
				return { data: getData(), newComments };
			} catch ( error ) {
				if ( isCommentsApiDisabledError( error ) ) {
					setCommentsApiDisabled( queryClient, siteId );
				}
				return { data: getData(), newComments: [], error };
			}
		}

		return { data: getData(), newComments: [] };
	}, [ number, postId, queryClient, siteId, status ] );
};
