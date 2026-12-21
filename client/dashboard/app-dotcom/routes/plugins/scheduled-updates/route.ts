import { createLazyRoute, createRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { pluginsRoute } from '../route';

export const pluginsScheduledUpdatesRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Scheduled updates' ),
			},
		],
	} ),
	getParentRoute: () => pluginsRoute,
	path: 'scheduled-updates',
} );

export const pluginsScheduledUpdatesIndexRoute = createRoute( {
	getParentRoute: () => pluginsScheduledUpdatesRoute,
	path: '/',
} ).lazy( () =>
	import( '.' ).then( ( d ) =>
		createLazyRoute( 'plugins-scheduled-updates-index' )( {
			component: d.default,
		} )
	)
);
