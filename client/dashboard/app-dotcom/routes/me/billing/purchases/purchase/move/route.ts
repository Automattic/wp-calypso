import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { _x } from '@wordpress/i18n';
import { purchaseSettingsRoute } from '../route';

export const movePurchaseRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				// translators: Moving a subscription, such as a plan or domain, to a different site.
				title: _x( 'Move to another site', 'subscription site transfer' ),
			},
		],
	} ),
	getParentRoute: () => purchaseSettingsRoute,
	path: 'move',
} ).lazy( () =>
	import( '.' ).then( ( d ) =>
		createLazyRoute( 'purchases-purchase-settings-move' )( {
			component: d.default,
		} )
	)
);
