import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { clientRoute } from '../route';

// `/client/subscriptions` – agency client subscriptions overview
export const clientSubscriptionsRoute = createRoute( {
	getParentRoute: () => clientRoute,
	path: 'subscriptions',
} ).lazy( () =>
	import( '.' ).then( ( d ) =>
		createLazyRoute( 'client-subscriptions' )( {
			component: d.default,
		} )
	)
);
