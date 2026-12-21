import { createLazyRoute, createRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { siteRoute } from '../../../route';
import { sitePerformanceBackendRoute, prefetchApmAggregate } from '../route';

export const sitePerformanceBackendTransactionsRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Transactions' ),
			},
		],
	} ),
	getParentRoute: () => sitePerformanceBackendRoute,
	path: 'transactions',
	loader: ( { params: { siteSlug } } ) => prefetchApmAggregate( siteSlug ),
} ).lazy( () =>
	import( '..' ).then( ( d ) =>
		createLazyRoute( 'site-performance-backend-transactions' )( {
			component: () => <d.default siteSlug={ siteRoute.useParams().siteSlug } tab="transactions" />,
		} )
	)
);
