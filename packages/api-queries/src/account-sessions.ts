import { fetchAccountSessions, isWpError, revokeAccountSession } from '@automattic/api-core';
import { mutationOptions, queryOptions } from '@tanstack/react-query';
import { queryClient } from './query-client';

export const accountSessionsQueryKey = [ 'me', 'sessions' ];
export const ACCOUNT_SESSIONS_PER_PAGE = 20;

export const accountSessionsQuery = ( page: number ) =>
	queryOptions( {
		queryKey: [ ...accountSessionsQueryKey, page ],
		queryFn: () => fetchAccountSessions( page, ACCOUNT_SESSIONS_PER_PAGE ),
		// Keep the loader result available until the lazy screen subscribes.
		staleTime: 5_000,
		gcTime: 5_000,
		meta: { persist: false },
	} );

export const revokeAccountSessionMutation = () =>
	mutationOptions( {
		meta: { statId: 'web-session-revoke' },
		mutationFn: ( { id }: { id: string; isCurrent: boolean | null } ) => revokeAccountSession( id ),
		onSettled: ( _, error, { isCurrent } ) => {
			if ( ! error && isCurrent ) {
				return;
			}
			if ( ! error || ( isWpError( error ) && error.statusCode === 404 ) ) {
				return queryClient.resetQueries( { queryKey: accountSessionsQueryKey } );
			}
		},
	} );
