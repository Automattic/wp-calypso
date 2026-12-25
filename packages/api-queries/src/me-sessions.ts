import { fetchWebSessions } from '@automattic/api-core';
import { queryOptions } from '@tanstack/react-query';

export const WEB_SESSIONS_PER_PAGE = 20;

export const webSessionsQuery = ( page: number ) =>
	queryOptions( {
		queryKey: [ 'me', 'sessions', page ],
		queryFn: () => fetchWebSessions( page, WEB_SESSIONS_PER_PAGE ),
		// Keep the loader result available until the lazy screen subscribes.
		staleTime: 5_000,
		gcTime: 5_000,
		meta: { persist: false },
	} );
