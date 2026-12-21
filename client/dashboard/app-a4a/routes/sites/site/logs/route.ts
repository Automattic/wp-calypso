import { createRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { dashboardRedirect } from '../../../../../app/router/redirect';
import { agencySiteRoute } from '../route';

// `/sites/$siteSlug/logs` – logs parent, redirects to the activity log
export const agencySiteLogsRoute = createRoute( {
	head: () => ( { meta: [ { title: __( 'Logs' ) } ] } ),
	getParentRoute: () => agencySiteRoute,
	path: 'logs',
} );

export const agencySiteLogsIndexRoute = createRoute( {
	getParentRoute: () => agencySiteLogsRoute,
	path: '/',
	beforeLoad: ( { params: { siteSlug } } ) => {
		throw dashboardRedirect( { to: `/sites/${ siteSlug }/logs/activity` } );
	},
} );
