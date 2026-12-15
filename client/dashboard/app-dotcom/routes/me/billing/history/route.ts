import { queryClient, sitesQuery, userReceiptsQuery } from '@automattic/api-queries';
import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { validateSortQueryParams } from '../../../../../app/hooks/use-persistent-view';
import { billingRoute } from '../route';

export const billingHistoryRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Billing history' ),
			},
		],
	} ),
	getParentRoute: () => billingRoute,
	path: '/history',
} );

export const billingHistoryIndexRoute = createRoute( {
	getParentRoute: () => billingHistoryRoute,
	path: '/',
	loader: () => {
		queryClient.prefetchQuery( userReceiptsQuery() );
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
	} => {
		return {
			page: typeof search.page === 'number' ? search.page : undefined,
			search: typeof search.search === 'string' ? search.search : undefined,
			...validateSortQueryParams( search ),
			site: typeof search.site === 'number' ? search.site : undefined,
		};
	},
} ).lazy( () =>
	import( '.' ).then( ( d ) =>
		createLazyRoute( 'billing-history-index' )( {
			component: d.default,
		} )
	)
);
