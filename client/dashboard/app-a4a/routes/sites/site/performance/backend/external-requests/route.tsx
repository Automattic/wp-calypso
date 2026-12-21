import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { agencySiteRoute } from '../../../route';
import { agencySitePerformanceBackendRoute, prefetchAgencyApmAggregate } from '../route';

export const agencySitePerformanceBackendExternalRequestsRoute = createRoute( {
	head: () => ( { meta: [ { title: __( 'External requests' ) } ] } ),
	getParentRoute: () => agencySitePerformanceBackendRoute,
	path: 'external-requests',
	loader: ( { params: { siteSlug } } ) => prefetchAgencyApmAggregate( siteSlug ),
} ).lazy( () =>
	import( '../../../../../../../app-dotcom/routes/sites/site/performance/backend' ).then( ( d ) =>
		createLazyRoute( 'agency-site-performance-backend-external-requests' )( {
			component: () => (
				<d.default siteSlug={ agencySiteRoute.useParams().siteSlug } tab="external-requests" />
			),
		} )
	)
);
