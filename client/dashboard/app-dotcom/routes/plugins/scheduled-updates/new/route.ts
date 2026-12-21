import { queryClient, sitesQuery } from '@automattic/api-queries';
import { createLazyRoute, createRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { pluginsScheduledUpdatesRoute } from '../route';

export const pluginsScheduledUpdatesNewRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'New schedule' ),
			},
		],
	} ),
	getParentRoute: () => pluginsScheduledUpdatesRoute,
	path: '/new',
	loader: async () => {
		queryClient.prefetchQuery( sitesQuery() );
	},
} ).lazy( () =>
	import( '.' ).then( ( d ) =>
		createLazyRoute( 'plugins-scheduled-updates-new' )( {
			component: d.default,
		} )
	)
);
