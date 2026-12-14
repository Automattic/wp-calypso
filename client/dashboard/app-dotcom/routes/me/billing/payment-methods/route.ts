import { queryClient, userPaymentMethodsQuery } from '@automattic/api-queries';
import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { billingRoute } from '../route';

export const paymentMethodsRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Payment methods' ),
			},
		],
	} ),
	getParentRoute: () => billingRoute,
	path: 'payment-methods',
} );

export const paymentMethodsIndexRoute = createRoute( {
	getParentRoute: () => paymentMethodsRoute,
	path: '/',
	loader: () => {
		queryClient.prefetchQuery(
			userPaymentMethodsQuery( {
				expired: true,
			} )
		);
	},
} ).lazy( () =>
	import( '.' ).then( ( d ) =>
		createLazyRoute( 'payment-methods' )( {
			component: d.default,
		} )
	)
);
