import { monetizeSubscriptionsQuery, queryClient } from '@automattic/api-queries';
import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { getMonetizeSubscriptionsPageTitle } from '../../../../../billing/memberships/utils';
import { billingRoute } from '../route';

export const billingMonetizeSubscriptionsRoute = createRoute( {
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

export const billingMonetizeSubscriptionsIndexRoute = createRoute( {
	getParentRoute: () => billingMonetizeSubscriptionsRoute,
	path: '/',
	loader: () => {
		queryClient.prefetchQuery( monetizeSubscriptionsQuery() );
	},
} ).lazy( () =>
	import( '.' ).then( ( d ) =>
		createLazyRoute( 'billing-monetize-subscriptions-index' )( {
			component: d.default,
		} )
	)
);
