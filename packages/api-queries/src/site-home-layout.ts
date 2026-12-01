import { fetchHomeLayout, skipHomeLayoutView } from '@automattic/api-core';
import { mutationOptions, queryOptions } from '@tanstack/react-query';
import { queryClient } from './query-client';
import type { HomeLayoutSkipParams } from '@automattic/api-core';

/**
 * My Home's layout. The server builds the whole My Home page to answer it, so
 * it is cached for a day and not retried; ask for it only where its answer
 * matters.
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
		mutationFn: ( params: HomeLayoutSkipParams ) => skipHomeLayoutView( siteId, params ),
		onSuccess: ( layout, { view } ) => {
			// Skipping a view answers with the next one; dismissing a card does not.
			if ( view ) {
				queryClient.setQueryData( siteHomeLayoutQuery( siteId ).queryKey, layout );
			} else {
				queryClient.invalidateQueries( siteHomeLayoutQuery( siteId ) );
			}
		},
	} );
