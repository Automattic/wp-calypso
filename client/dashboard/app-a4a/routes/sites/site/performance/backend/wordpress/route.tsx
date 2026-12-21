import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { agencySiteRoute } from '../../../route';
import { agencySitePerformanceBackendRoute, prefetchAgencyApmAggregate } from '../route';

export const agencySitePerformanceBackendWordPressRoute = createRoute( {
	head: () => ( { meta: [ { title: __( 'WordPress' ) } ] } ),
	getParentRoute: () => agencySitePerformanceBackendRoute,
	path: 'wordpress',
	loader: ( { params: { siteSlug } } ) => prefetchAgencyApmAggregate( siteSlug ),
} ).lazy( () =>
	import( '../../../../../../../app-dotcom/routes/sites/site/performance/backend' ).then( ( d ) =>
		createLazyRoute( 'agency-site-performance-backend-wordpress' )( {
			component: () => (
				<d.default siteSlug={ agencySiteRoute.useParams().siteSlug } tab="wordpress" />
			),
		} )
	)
);
