import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { billingPaymentMethodsRoute } from '../route';

export const billingPaymentMethodsAddRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Add payment method' ),
			},
		],
	} ),
	getParentRoute: () => billingPaymentMethodsRoute,
	path: 'add',
} ).lazy( () =>
	import( '.' ).then( ( d ) =>
		createLazyRoute( 'billing-payment-methods-add' )( {
			component: d.default,
		} )
	)
);
