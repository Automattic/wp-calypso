import {
	allowedPaymentMethodsQuery,
	queryClient,
	userPaymentMethodsQuery,
} from '@automattic/api-queries';
import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { purchaseSettingsRoute } from '../../route';

export const changePaymentMethodRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Update payment method' ),
			},
		],
	} ),
	getParentRoute: () => purchaseSettingsRoute,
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
		createLazyRoute( 'purchases-purchase-settings-change-payment-method' )( {
			component: d.default,
		} )
	)
);
