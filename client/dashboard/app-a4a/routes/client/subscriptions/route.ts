import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { agencyClientRoute } from '../route';

// `/client/subscriptions` – agency client subscriptions overview
export const agencyClientSubscriptionsRoute = createRoute( {
	getParentRoute: () => agencyClientRoute,
	path: 'subscriptions',
} ).lazy( () =>
	import( '../../../../agency-client/subscriptions' ).then( ( d ) =>
		createLazyRoute( 'agency-client-subscriptions' )( {
			component: d.default,
		} )
	)
);
