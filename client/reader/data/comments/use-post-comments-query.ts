import { fetchSitePostReplies } from '@automattic/api-core';
import { siteCommentsInfiniteQuery } from '@automattic/api-queries';
import {
	useInfiniteQuery,
	useQueryClient,
	type InfiniteData,
	type QueryClient,
} from '@tanstack/react-query';
import { useCallback } from 'react';
import { isCommentsApiDisabledError, setCommentsApiDisabled } from './api-disabled';
import type { SiteComment, SitePostRepliesResponse } from '@automattic/api-core';
import type { SiteCommentsPageParam } from '@automattic/api-queries';

type PostCommentsData = InfiniteData< SitePostRepliesResponse, SiteCommentsPageParam >;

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

const getQueryOptions = (
	{ siteId, postId, status = 'approved', number }: UsePostCommentsQueryParams,
	queryClient: QueryClient
) => {
	const queryOptions = siteCommentsInfiniteQuery( {
		siteId: siteId ?? 0,
		postId: postId ?? 0,
		status,
		number,
	} );

	return {
		...queryOptions,
		queryFn: async ( context: Parameters< NonNullable< typeof queryOptions.queryFn > >[ 0 ] ) => {
			try {
				return await queryOptions.queryFn!( context );
			} catch ( error ) {
				if ( siteId && isCommentsApiDisabledError( error ) ) {
					setCommentsApiDisabled( queryClient, siteId );
				}
				throw error;
			}
		},
	};
};

export const usePostCommentsQuery = (
	params: UsePostCommentsQueryParams,
	{ enabled = true, retry = false, ...options }: UseCommentsOptions = {}
) => {
	const queryClient = useQueryClient();

	return useInfiniteQuery( {
		...getQueryOptions( params, queryClient ),
		...options,
		enabled: Boolean( enabled && params.siteId && params.postId ),
		retry,
	} );
};

/**
 * Returns a function that checks for comments newer than the loaded thread and, when there
 * are any, reloads the thread from its newest comment. It resolves to the comments the reload
 * added that are newer than the ones loaded before, oldest first.
 *
 * The check doesn't add its result to the thread, which `fetchPreviousPage` would: the thread's
 * total, the next check and every refetch all start from the first page. It asks for one newer
 * comment, then reloads enough pages to cover every loaded comment plus the new ones. A page
 * after the first can repeat the previous page's oldest comment, since `before` includes it,
 * so each counts for one comment less than the page size.
 */
export const useFetchNewerPostComments = ( params: UsePostCommentsQueryParams ) => {
	const { siteId, postId, status = 'approved', number } = params;
	const queryClient = useQueryClient();

	return useCallback( async (): Promise< { newComments: SiteComment[] } > => {
		const queryOptions = getQueryOptions( { siteId, postId, status, number }, queryClient );
		const pageSize = queryOptions.queryKey[ 6 ].number;
		const data = queryClient.getQueryData< PostCommentsData >( queryOptions.queryKey );

		const isFetching = () => queryClient.isFetching( { queryKey: queryOptions.queryKey } ) > 0;

		// A hidden tab waits for the next check, and so does a thread that is loading pages,
		// since a reload would join that fetch.
		if ( ! siteId || ! postId || document.visibilityState === 'hidden' || isFetching() ) {
			return { newComments: [] };
		}

		try {
			// With nothing cached, e.g. after the first load failed, load the first page again.
			if ( ! data?.pages.length ) {
				await queryClient.fetchInfiniteQuery( { ...queryOptions, staleTime: 0 } );
				return { newComments: [] };
			}

			const pageParam = queryOptions.getPreviousPageParam?.(
				data.pages[ 0 ],
				data.pages,
				data.pageParams[ 0 ],
				data.pageParams
			);
			if ( ! pageParam?.after ) {
				return { newComments: [] };
			}

			const newer = await fetchSitePostReplies( {
				siteId,
				postId,
				status,
				number: 1,
				order: 'ASC',
				after: pageParam.after,
				offset: pageParam.offset,
			} );
			// Pages that loaded during the check aren't in `data`, so a reload from it would drop them.
			if (
				! newer.comments.length ||
				isFetching() ||
				queryClient.getQueryData( queryOptions.queryKey ) !== data
			) {
				return { newComments: [] };
			}

			const knownIds = new Set(
				data.pages.flatMap( ( page ) => page.comments.map( ( comment ) => comment.ID ) )
			);
			// `found` counts every comment from `after` on, including the loaded ones `offset` skips.
			const newCount = Math.max( ( newer.found ?? 0 ) - ( pageParam.offset ?? 0 ), 1 );
			const commentsPastFirstPage = Math.max( knownIds.size + newCount - pageSize, 0 );
			const pages = Math.max(
				data.pages.length,
				1 + Math.ceil( commentsPastFirstPage / Math.max( pageSize - 1, 1 ) )
			);

			const reloaded = await queryClient.fetchInfiniteQuery( {
				...queryOptions,
				pages,
				staleTime: 0,
			} );
			const after = Date.parse( pageParam.after );

			return {
				newComments: reloaded.pages
					.flatMap( ( page ) => page.comments )
					.filter(
						( comment ) => ! knownIds.has( comment.ID ) && Date.parse( comment.date ?? '' ) >= after
					)
					.reverse(),
			};
		} catch ( error ) {
			if ( isCommentsApiDisabledError( error ) ) {
				setCommentsApiDisabled( queryClient, siteId );
			}
			return { newComments: [] };
		}
	}, [ number, postId, queryClient, siteId, status ] );
};
