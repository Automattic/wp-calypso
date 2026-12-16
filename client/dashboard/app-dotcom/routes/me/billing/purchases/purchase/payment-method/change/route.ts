import {
	allowedPaymentMethodsQuery,
	queryClient,
	userPaymentMethodsQuery,
} from '@automattic/api-queries';
import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { billingPurchaseRoute } from '../../route';

export const billingPurchasePaymentMethodChangeRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Update payment method' ),
			},
		],
	} ),
	getParentRoute: () => billingPurchaseRoute,
	path: 'payment-method/change',
	loader: () => {
		queryClient.prefetchQuery( allowedPaymentMethodsQuery() );
		queryClient.prefetchQuery( userPaymentMethodsQuery( { type: 'card' } ) );
	},
	validateSearch: ( search ): { redirect_to?: string } => {
		return {
			redirect_to: typeof search.redirect_to === 'string' ? search.redirect_to : undefined,
		};
	},
} ).lazy( () =>
	import( '.' ).then( ( d ) =>
		createLazyRoute( 'billing-purchase-payment-method-change' )( {
			component: d.default,
		} )
	)
);
