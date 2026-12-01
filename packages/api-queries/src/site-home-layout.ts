import { fetchHomeLayout, skipHomeLayoutView } from '@automattic/api-core';
import { mutationOptions, queryOptions } from '@tanstack/react-query';
import { queryClient } from './query-client';

/**
 * The server builds all of My Home to answer, so it is cached for a day and
 * not retried; ask for it only where its answer matters.
 */
export const siteHomeLayoutQuery = ( siteId: number ) =>
	queryOptions( {
		queryKey: [ 'site', siteId, 'home-layout' ],
		queryFn: () => fetchHomeLayout( siteId ),
		staleTime: 24 * 60 * 60 * 1000,
		retry: false,
	} );

export const siteHomeLayoutSkipMutation = ( siteId: number ) =>
	mutationOptions( {
		meta: { statId: 'site-home-layout-skip' },
		mutationFn: ( view: string ) => skipHomeLayoutView( siteId, view ),
		onSuccess: ( layout ) => {
			queryClient.setQueryData( siteHomeLayoutQuery( siteId ).queryKey, layout );
		},
	} );
