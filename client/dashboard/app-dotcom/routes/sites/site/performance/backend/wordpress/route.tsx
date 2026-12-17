import { createLazyRoute, createRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { siteRoute } from '../../../route';
import { sitePerformanceBackendRoute, prefetchApmAggregate } from '../route';

export const sitePerformanceBackendWordPressRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'WordPress' ),
			},
		],
	} ),
	getParentRoute: () => sitePerformanceBackendRoute,
	path: 'wordpress',
	loader: ( { params: { siteSlug } } ) => prefetchApmAggregate( siteSlug ),
} ).lazy( () =>
	import( '..' ).then( ( d ) =>
		createLazyRoute( 'site-performance-backend-wordpress' )( {
			component: () => <d.default siteSlug={ siteRoute.useParams().siteSlug } tab="wordpress" />,
		} )
	)
);
