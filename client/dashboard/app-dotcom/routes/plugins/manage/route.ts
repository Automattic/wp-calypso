import {
	marketplacePluginsQuery,
	pluginsQuery,
	queryClient,
	rawUserPreferencesQuery,
	sitesQuery,
} from '@automattic/api-queries';
import { createLazyRoute, createRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { pluginsRoute } from '../route';

export const pluginsManageRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Manage plugins' ),
			},
		],
	} ),
	getParentRoute: () => pluginsRoute,
	path: 'manage',
	loader: async () => {
		queryClient.prefetchQuery( marketplacePluginsQuery() );
		queryClient.prefetchQuery( pluginsQuery() );
		queryClient.prefetchQuery( sitesQuery() );
		await queryClient.ensureQueryData( rawUserPreferencesQuery() );
	},
} );

export const pluginsManageIndexRoute = createRoute( {
	getParentRoute: () => pluginsManageRoute,
	path: '/',
} ).lazy( () =>
	import( '.' ).then( ( d ) =>
		createLazyRoute( 'plugins-manage-index' )( {
			component: d.default,
		} )
	)
);
