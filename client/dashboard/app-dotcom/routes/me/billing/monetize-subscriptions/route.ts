import { monetizeSubscriptionsQuery, queryClient } from '@automattic/api-queries';
import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { getMonetizeSubscriptionsPageTitle } from '../../../../../billing/memberships/utils';
import { billingRoute } from '../route';

export const monetizeSubscriptionsRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: getMonetizeSubscriptionsPageTitle(),
			},
		],
	} ),
	getParentRoute: () => billingRoute,
	path: 'monetize-subscriptions',
} );

export const monetizeSubscriptionsIndexRoute = createRoute( {
	getParentRoute: () => monetizeSubscriptionsRoute,
	path: '/',
	loader: () => {
		queryClient.prefetchQuery( monetizeSubscriptionsQuery() );
	},
} ).lazy( () =>
	import( '.' ).then( ( d ) =>
		createLazyRoute( 'monetize-subscriptions' )( {
			component: d.default,
		} )
	)
);
