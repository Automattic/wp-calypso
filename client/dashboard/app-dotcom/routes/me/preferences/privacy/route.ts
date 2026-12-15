import { queryClient, userNotificationsSettingsQuery } from '@automattic/api-queries';
import { isEnabled } from '@automattic/calypso-config';
import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { preferencesRoute } from '../route';

export const preferencesPrivacyRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Privacy' ),
			},
		],
	} ),
	getParentRoute: () => preferencesRoute,
	path: 'privacy',
	loader: () =>
		isEnabled( 'me/email-tracking-consent' )
			? queryClient.ensureQueryData( userNotificationsSettingsQuery() )
			: undefined,
} ).lazy( () =>
	import( '.' ).then( ( d ) =>
		createLazyRoute( 'preferences-privacy' )( {
			component: d.default,
		} )
	)
);
