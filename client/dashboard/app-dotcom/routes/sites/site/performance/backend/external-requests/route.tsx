import { createLazyRoute, createRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { siteRoute } from '../../../route';
import { sitePerformanceBackendRoute, prefetchApmAggregate } from '../route';

export const sitePerformanceBackendExternalRequestsRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'External requests' ),
			},
		],
	} ),
	getParentRoute: () => sitePerformanceBackendRoute,
	path: 'external-requests',
	loader: ( { params: { siteSlug } } ) => prefetchApmAggregate( siteSlug ),
} ).lazy( () =>
	import( '..' ).then( ( d ) =>
		createLazyRoute( 'site-performance-backend-external-requests' )( {
			component: () => (
				<d.default siteSlug={ siteRoute.useParams().siteSlug } tab="external-requests" />
			),
		} )
	)
);
