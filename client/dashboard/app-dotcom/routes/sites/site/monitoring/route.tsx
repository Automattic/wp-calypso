import { createLazyRoute, createRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { siteRoute } from '../route';

export const siteMonitoringRoute = createRoute( {
	staticData: { requiresSiteTypeSupport: 'monitoring' },
	head: () => ( {
		meta: [
			{
				title: __( 'Monitoring' ),
			},
		],
	} ),
	getParentRoute: () => siteRoute,
	path: 'monitoring',
} ).lazy( () =>
	import( '.' ).then( ( d ) =>
		createLazyRoute( 'site-monitoring' )( {
			component: () => <d.default siteSlug={ siteRoute.useParams().siteSlug } />,
		} )
	)
);
