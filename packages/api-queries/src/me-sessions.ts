import { fetchWebSessions } from '@automattic/api-core';
import { infiniteQueryOptions } from '@tanstack/react-query';

const PER_PAGE = 20;

export const webSessionsInfiniteQuery = () =>
	infiniteQueryOptions( {
		queryKey: [ 'me', 'sessions' ],
		queryFn: ( { pageParam } ) => fetchWebSessions( pageParam, PER_PAGE ),
		initialPageParam: 1,
		getNextPageParam: ( lastPage, pages ) => ( lastPage.hasMore ? pages.length + 1 : undefined ),
		// Keep the loader result available until the lazy screen subscribes.
		staleTime: 5_000,
		gcTime: 5_000,
		meta: { persist: false },
	} );
