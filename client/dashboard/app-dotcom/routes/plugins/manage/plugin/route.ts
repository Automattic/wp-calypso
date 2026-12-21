import { marketplacePluginsQuery, pluginsQuery, queryClient } from '@automattic/api-queries';
import { createRoute } from '@tanstack/react-router';
import { pluginsManageIndexRoute } from '../route';

export const pluginsManagePluginRoute = createRoute( {
	getParentRoute: () => pluginsManageIndexRoute,
	path: '$pluginId',
	loader: async () => {
		queryClient.prefetchQuery( marketplacePluginsQuery() );
		queryClient.prefetchQuery( pluginsQuery() );
	},
} );
