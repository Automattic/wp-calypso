import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { meRoute } from '../route';

export const billingRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Billing' ),
			},
		],
	} ),
	getParentRoute: () => meRoute,
	path: 'billing',
} );

export const billingIndexRoute = createRoute( {
	getParentRoute: () => billingRoute,
	path: '/',
} ).lazy( () =>
	import( '.' ).then( ( d ) =>
		createLazyRoute( 'billing-index' )( {
			component: d.default,
		} )
	)
);
