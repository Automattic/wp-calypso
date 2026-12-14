import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { paymentMethodsRoute } from '../route';

export const addPaymentMethodRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Add payment method' ),
			},
		],
	} ),
	getParentRoute: () => paymentMethodsRoute,
	path: 'add',
} ).lazy( () =>
	import( '.' ).then( ( d ) =>
		createLazyRoute( 'purchases-purchase-settings-add-payment-method' )( {
			component: d.default,
		} )
	)
);
