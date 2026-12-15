import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { meNotificationsRoute } from '../route';

export const meNotificationsSitesRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Sites' ),
			},
		],
	} ),
	getParentRoute: () => meNotificationsRoute,
	path: '/sites',
} ).lazy( () =>
	import( '.' ).then( ( d ) =>
		createLazyRoute( 'me-notifications-sites' )( {
			component: d.default,
		} )
	)
);
