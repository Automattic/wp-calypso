import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { dashboardRedirect } from '../../../../../app/router/redirect';
import { prefetchApmAccess } from '../../../../../sites/apm/utils/backend-access';
import { agencySiteRoute } from '../route';

// `/sites/$siteSlug/performance` - layout hosting the page speed and server response views
export const agencySitePerformanceRoute = createRoute( {
	staticData: { requiresSiteTypeSupport: 'performance' },
	head: () => ( { meta: [ { title: __( 'Performance' ) } ] } ),
	getParentRoute: () => agencySiteRoute,
	path: 'performance',
	loader: () => prefetchApmAccess(),
} ).lazy( () =>
	import( '../../../../../app-dotcom/routes/sites/site/performance/layout' ).then( ( d ) =>
		createLazyRoute( 'agency-site-performance' )( {
			component: () => <d.default siteSlug={ agencySiteRoute.useParams().siteSlug } />,
		} )
	)
);

export const agencySitePerformanceIndexRoute = createRoute( {
	getParentRoute: () => agencySitePerformanceRoute,
	path: '/',
	beforeLoad: ( { params: { siteSlug } } ) => {
		throw dashboardRedirect( { to: `/sites/${ siteSlug }/performance/frontend` } );
	},
} );
