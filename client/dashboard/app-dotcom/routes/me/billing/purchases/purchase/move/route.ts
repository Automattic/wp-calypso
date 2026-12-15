import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { _x } from '@wordpress/i18n';
import { billingPurchaseRoute } from '../route';

export const billingPurchaseMoveRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				// translators: Moving a subscription, such as a plan or domain, to a different site.
				title: _x( 'Move to another site', 'subscription site transfer' ),
			},
		],
	} ),
	getParentRoute: () => billingPurchaseRoute,
	path: 'move',
} ).lazy( () =>
	import( '.' ).then( ( d ) =>
		createLazyRoute( 'billing-purchase-move' )( {
			component: d.default,
		} )
	)
);
