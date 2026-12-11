import {
	queryClient,
	rawUserPreferencesQuery,
	userNotificationsSettingsQuery,
} from '@automattic/api-queries';
import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { notificationsRoute } from '../route';

export const notificationsExtrasRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Extras' ),
			},
		],
	} ),
	getParentRoute: () => notificationsRoute,
	path: '/extras',
	loader: () =>
		Promise.all( [
			queryClient.ensureQueryData( userNotificationsSettingsQuery() ),
			queryClient.ensureQueryData( rawUserPreferencesQuery() ),
		] ),
} ).lazy( () =>
	import( '.' ).then( ( d ) =>
		createLazyRoute( 'notifications-extras' )( {
			component: d.default,
		} )
	)
);
