import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { getMonetizeSubscriptionsPageTitle } from '../../../../../../billing/memberships/utils';
import { billingMonetizeSubscriptionsRoute } from '../route';

export const billingMonetizeSubscriptionRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: getMonetizeSubscriptionsPageTitle(),
			},
		],
	} ),
	getParentRoute: () => billingMonetizeSubscriptionsRoute,
	path: '$subscriptionId',
} ).lazy( () =>
	import( '.' ).then( ( d ) =>
		createLazyRoute( 'billing-monetize-subscription' )( {
			component: d.default,
		} )
	)
);
