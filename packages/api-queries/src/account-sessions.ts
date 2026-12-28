import { fetchWebSessions, isWpError, revokeWebSession } from '@automattic/api-core';
import { mutationOptions, queryOptions } from '@tanstack/react-query';
import { queryClient } from './query-client';

export const webSessionsQueryKey = [ 'me', 'sessions' ];
export const WEB_SESSIONS_PER_PAGE = 20;

export const webSessionsQuery = ( page: number ) =>
	queryOptions( {
		queryKey: [ ...webSessionsQueryKey, page ],
		queryFn: () => fetchWebSessions( page, WEB_SESSIONS_PER_PAGE ),
		// Keep the loader result available until the lazy screen subscribes.
		staleTime: 5_000,
		gcTime: 5_000,
		meta: { persist: false },
	} );

export const revokeWebSessionMutation = () =>
	mutationOptions( {
		meta: { statId: 'web-session-revoke' },
		mutationFn: ( { id }: { id: string; isCurrent: boolean | null } ) => revokeWebSession( id ),
		onSettled: ( _, error, { id, isCurrent } ) => {
			if ( ! error && isCurrent ) {
				return;
			}
			if ( ! error || ( isWpError( error ) && error.statusCode === 404 ) ) {
				const filters = { queryKey: webSessionsQueryKey };
				queryClient.removeQueries( { ...filters, type: 'inactive' } );
				queryClient.cancelQueries( filters );
				queryClient.setQueriesData< Awaited< ReturnType< typeof fetchWebSessions > > >(
					filters,
					( page ) =>
						page && {
							...page,
							sessions: page.sessions.filter( ( session ) => session.session_id !== id ),
						}
				);
				queryClient.invalidateQueries( filters );
			}
		},
	} );
