import { onlineManager } from '@tanstack/react-query';
import { normalizeRouteId } from '../performance-tracking';
import type { Query, QueryClient } from '@tanstack/react-query';
import type { AnyRouter } from '@tanstack/react-router';

const MAX_QUERY_KEYS = 5;

// The first part of the key, and the resource after a numeric ID. The other
// parts can hold site slugs, domain names and search terms.
function describeQuery( { queryKey }: Query ): string {
	const [ name, id, resource ] = queryKey;
	return typeof id === 'number' && typeof resource === 'string'
		? `${ name }/${ resource }`
		: String( name );
}

function describeQueries( queries: Query[] ): string {
	return queries.slice( 0, MAX_QUERY_KEYS ).map( describeQuery ).join( ',' );
}

/**
 * Describes a navigation that hasn't finished, to tell apart a slow network
 * (requests fetching, the query cache updated recently), a browser that reports
 * itself offline (requests paused) and an API transport that stopped answering
 * (requests fetching, no update for a long time).
 */
export function getStalledNavigationProperties( router: AnyRouter, queryClient: QueryClient ) {
	const queries = queryClient.getQueryCache().getAll();
	const fetching = queries.filter( ( query ) => query.state.fetchStatus === 'fetching' );
	const paused = queries.filter( ( query ) => query.state.fetchStatus === 'paused' );
	// Also moved by `setQueryData()`, so it's the last update to the cache, not only the last API response.
	const lastUpdatedAt = Math.max(
		0,
		...queries.map( ( query ) => Math.max( query.state.dataUpdatedAt, query.state.errorUpdatedAt ) )
	);

	return {
		to_route: normalizeRouteId(
			router.getMatchedRoutes( router.state.location.pathname )[ 0 ].at( -1 )?.id
		),
		is_initial_load: ! router.state.resolvedLocation,
		navigator_online: navigator.onLine,
		query_online: onlineManager.isOnline(),
		queries_fetching: fetching.length,
		queries_paused: paused.length,
		fetching_keys: describeQueries( fetching ),
		paused_keys: describeQueries( paused ),
		ms_since_last_query_update: lastUpdatedAt ? Date.now() - lastUpdatedAt : -1,
		visibility_state: document.visibilityState,
	};
}
