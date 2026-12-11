import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { getMonetizeSubscriptionsPageTitle } from '../../../../../../billing/memberships/utils';
import { monetizeSubscriptionsRoute } from '../route';

export const monetizeSubscriptionRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: getMonetizeSubscriptionsPageTitle(),
			},
		],
	} ),
	getParentRoute: () => monetizeSubscriptionsRoute,
	path: '$subscriptionId',
} ).lazy( () =>
	import( '.' ).then( ( d ) =>
		createLazyRoute( 'monetize-subscription' )( {
			component: d.default,
		} )
	)
);
