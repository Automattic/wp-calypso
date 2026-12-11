import { queryClient, sitesQuery } from '@automattic/api-queries';
import { createLazyRoute, createRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { pluginsScheduledUpdatesRoute } from '../../route';

export const pluginsScheduledUpdatesEditRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Edit schedule' ),
			},
		],
	} ),
	getParentRoute: () => pluginsScheduledUpdatesRoute,
	path: '/edit/$scheduleId',
	loader: async () => {
		queryClient.prefetchQuery( sitesQuery() );
	},
} ).lazy( () =>
	import( '.' ).then( ( d ) =>
		createLazyRoute( 'plugins-scheduled-updates-edit' )( {
			component: d.default,
		} )
	)
);
