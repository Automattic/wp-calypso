import {
	queryClient,
	sitesQuery,
	userPaymentMethodsQuery,
	userPurchasesQuery,
	userTransferredPurchasesQuery,
} from '@automattic/api-queries';
import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { validateSortQueryParams } from '../../../../../app/hooks/use-persistent-view';
import { billingRoute } from '../route';

export const billingPurchasesRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Active upgrades' ),
			},
		],
	} ),
	getParentRoute: () => billingRoute,
	path: '/purchases',
} );

export const billingPurchasesIndexRoute = createRoute( {
	getParentRoute: () => billingPurchasesRoute,
	path: '/',
	loader: () => {
		queryClient.prefetchQuery( userPurchasesQuery() );
		queryClient.prefetchQuery( userTransferredPurchasesQuery() );
		queryClient.prefetchQuery( userPaymentMethodsQuery( {} ) );
		queryClient.prefetchQuery( sitesQuery() );
	},
	validateSearch: (
		search
	): {
		page?: number;
		search?: string;
		sort?: string;
		order?: 'asc' | 'desc';
		site?: number;
		renewalPayment?: 'failed';
		removed?: string;
		removedDomain?: string;
		removedId?: number;
	} => {
		return {
			page: typeof search.page === 'number' ? search.page : undefined,
			search: typeof search.search === 'string' ? search.search : undefined,
			...validateSortQueryParams( search ),
			site: typeof search.site === 'number' ? search.site : undefined,
			renewalPayment: search.renewalPayment === 'failed' ? 'failed' : undefined,
			removed: typeof search.removed === 'string' ? search.removed : undefined,
			removedDomain: typeof search.removedDomain === 'string' ? search.removedDomain : undefined,
			removedId: typeof search.removedId === 'number' ? search.removedId : undefined,
		};
	},
} ).lazy( () =>
	import( '.' ).then( ( d ) =>
		createLazyRoute( 'billing-purchases-index' )( {
			component: d.default,
		} )
	)
);
