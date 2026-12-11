import { createLazyRoute, createRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { dashboardRedirect } from '../../../../../app/router/redirect';
import { prefetchApmAccess } from '../../../../../sites/apm/utils/backend-access';
import { siteRoute } from '../route';

export const sitePerformanceRoute = createRoute( {
	staticData: { requiresSiteTypeSupport: 'performance' },
	head: () => ( {
		meta: [
			{
				title: __( 'Performance' ),
			},
		],
	} ),
	getParentRoute: () => siteRoute,
	path: 'performance',
	loader: () => prefetchApmAccess(),
} ).lazy( () =>
	import( './layout' ).then( ( d ) =>
		createLazyRoute( 'site-performance' )( {
			component: () => <d.default siteSlug={ siteRoute.useParams().siteSlug } />,
		} )
	)
);

export const sitePerformanceIndexRoute = createRoute( {
	getParentRoute: () => sitePerformanceRoute,
	path: '/',
	beforeLoad: ( { params } ) => {
		throw dashboardRedirect( { to: `/sites/${ params.siteSlug }/performance/frontend` } );
	},
} );
