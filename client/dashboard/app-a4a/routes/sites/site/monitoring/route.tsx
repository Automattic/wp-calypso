import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { agencySiteRoute } from '../route';

// `/sites/$siteSlug/monitoring` – server stats detailed view (WP.com sites only)
export const agencySiteMonitoringRoute = createRoute( {
	staticData: { requiresSiteTypeSupport: 'monitoring' },
	head: () => ( { meta: [ { title: __( 'Monitoring' ) } ] } ),
	getParentRoute: () => agencySiteRoute,
	path: 'monitoring',
} ).lazy( () =>
	import( '../../../../../app-dotcom/routes/sites/site/monitoring' ).then( ( d ) =>
		createLazyRoute( 'agency-site-monitoring' )( {
			component: () => <d.default siteSlug={ agencySiteRoute.useParams().siteSlug } />,
		} )
	)
);
