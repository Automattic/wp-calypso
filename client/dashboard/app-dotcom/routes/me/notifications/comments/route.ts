import {
	queryClient,
	userNotificationsDevicesQuery,
	userNotificationsSettingsQuery,
} from '@automattic/api-queries';
import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { notificationsRoute } from '../route';

export const notificationsCommentsRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Comments' ),
			},
		],
	} ),
	getParentRoute: () => notificationsRoute,
	path: '/comments',
	loader: () =>
		Promise.all( [
			queryClient.ensureQueryData( userNotificationsSettingsQuery() ),
			queryClient.ensureQueryData( userNotificationsDevicesQuery() ),
		] ),
} ).lazy( () =>
	import( '.' ).then( ( d ) =>
		createLazyRoute( 'notifications-comments' )( {
			component: d.default,
		} )
	)
);
