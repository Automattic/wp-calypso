import {
	queryClient,
	userNotificationsDevicesQuery,
	userNotificationsSettingsQuery,
} from '@automattic/api-queries';
import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { meNotificationsRoute } from '../route';

export const meNotificationsCommentsRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Comments' ),
			},
		],
	} ),
	getParentRoute: () => meNotificationsRoute,
	path: '/comments',
	loader: () =>
		Promise.all( [
			queryClient.ensureQueryData( userNotificationsSettingsQuery() ),
			queryClient.ensureQueryData( userNotificationsDevicesQuery() ),
		] ),
} ).lazy( () =>
	import( '.' ).then( ( d ) =>
		createLazyRoute( 'me-notifications-comments' )( {
			component: d.default,
		} )
	)
);
