import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { meNotificationsRoute } from '../route';

export const meNotificationsEmailsRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Emails' ),
			},
		],
	} ),
	getParentRoute: () => meNotificationsRoute,
	path: '/emails',
} ).lazy( () =>
	import( '.' ).then( ( d ) =>
		createLazyRoute( 'me-notifications-emails' )( {
			component: d.default,
		} )
	)
);
