import {
	queryClient,
	rawUserPreferencesQuery,
	userNotificationsSettingsQuery,
} from '@automattic/api-queries';
import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { meNotificationsRoute } from '../route';

export const meNotificationsExtrasRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Extras' ),
			},
		],
	} ),
	getParentRoute: () => meNotificationsRoute,
	path: '/extras',
	loader: () =>
		Promise.all( [
			queryClient.ensureQueryData( userNotificationsSettingsQuery() ),
			queryClient.ensureQueryData( rawUserPreferencesQuery() ),
		] ),
} ).lazy( () =>
	import( '.' ).then( ( d ) =>
		createLazyRoute( 'me-notifications-extras' )( {
			component: d.default,
		} )
	)
);
