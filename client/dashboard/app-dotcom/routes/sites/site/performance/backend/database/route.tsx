import { createLazyRoute, createRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { siteRoute } from '../../../route';
import { sitePerformanceBackendRoute, prefetchApmAggregate } from '../route';

export const sitePerformanceBackendDatabaseRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Database' ),
			},
		],
	} ),
	getParentRoute: () => sitePerformanceBackendRoute,
	path: 'database',
	loader: ( { params: { siteSlug } } ) => prefetchApmAggregate( siteSlug ),
} ).lazy( () =>
	import( '..' ).then( ( d ) =>
		createLazyRoute( 'site-performance-backend-database' )( {
			component: () => <d.default siteSlug={ siteRoute.useParams().siteSlug } tab="database" />,
		} )
	)
);
