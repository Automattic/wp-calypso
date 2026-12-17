import { LogType } from '@automattic/api-core';
import { createLazyRoute, createRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { siteRoute } from '../../route';
import { siteLogsRoute, loadSiteLogsRoute } from '../route';

export const siteLogsServerRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Web server' ),
			},
		],
	} ),
	getParentRoute: () => siteLogsRoute,
	path: 'server',
	loader: loadSiteLogsRoute,
} ).lazy( () =>
	import( '..' ).then( ( d ) =>
		createLazyRoute( 'site-logs-server' )( {
			component: () => (
				<d.default logType={ LogType.SERVER } siteSlug={ siteRoute.useParams().siteSlug } />
			),
		} )
	)
);
