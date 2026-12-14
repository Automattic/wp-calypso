import { LogType } from '@automattic/api-core';
import { createLazyRoute, createRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { siteRoute } from '../../route';
import { siteLogsRoute, loadSiteLogsRoute } from '../route';

export const siteLogsActivityRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Activity' ),
			},
		],
	} ),
	getParentRoute: () => siteLogsRoute,
	path: 'activity',
	loader: loadSiteLogsRoute,
} ).lazy( () =>
	import( '..' ).then( ( d ) =>
		createLazyRoute( 'site-logs-activity' )( {
			component: () => (
				<d.default logType={ LogType.ACTIVITY } siteSlug={ siteRoute.useParams().siteSlug } />
			),
		} )
	)
);
