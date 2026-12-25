import { fetchUserSitesPlugins } from '@automattic/api-core';
import { queryOptions } from '@tanstack/react-query';
import { queryClient } from './query-client';

export const pluginsQuery = () =>
	queryOptions( {
		queryKey: [ 'me', 'sites-plugins' ],
		queryFn: () => fetchUserSitesPlugins(),
	} );

// Trigger `isLoading` state
export const resetPlugins = () => {
	queryClient.resetQueries( pluginsQuery() );
};

export const invalidatePlugins = () => {
	queryClient.invalidateQueries( pluginsQuery() );
};
