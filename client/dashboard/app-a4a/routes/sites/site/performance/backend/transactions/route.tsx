import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { agencySiteRoute } from '../../../route';
import { agencySitePerformanceBackendRoute, prefetchAgencyApmAggregate } from '../route';

export const agencySitePerformanceBackendTransactionsRoute = createRoute( {
	head: () => ( { meta: [ { title: __( 'Transactions' ) } ] } ),
	getParentRoute: () => agencySitePerformanceBackendRoute,
	path: 'transactions',
	loader: ( { params: { siteSlug } } ) => prefetchAgencyApmAggregate( siteSlug ),
} ).lazy( () =>
	import( '../../../../../../../app-dotcom/routes/sites/site/performance/backend' ).then( ( d ) =>
		createLazyRoute( 'agency-site-performance-backend-transactions' )( {
			component: () => (
				<d.default siteSlug={ agencySiteRoute.useParams().siteSlug } tab="transactions" />
			),
		} )
	)
);
