import { LogType } from '@automattic/api-core';
import { createLazyRoute, createRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { VALUES_SEVERITY } from '../../../../../../sites/logs/dataviews/constants';
import { siteRoute } from '../../route';
import { siteLogsRoute, loadSiteLogsRoute } from '../route';

export const siteLogsPhpRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'PHP errors' ),
			},
		],
	} ),
	getParentRoute: () => siteLogsRoute,
	path: 'php',
	loader: loadSiteLogsRoute,
	validateSearch: ( search ): { severity?: ( typeof VALUES_SEVERITY )[ number ] } => ( {
		severity: VALUES_SEVERITY.find( ( v ) => v === search.severity ),
	} ),
} ).lazy( () =>
	import( '..' ).then( ( d ) =>
		createLazyRoute( 'site-logs-php' )( {
			component: () => (
				<d.default logType={ LogType.PHP } siteSlug={ siteRoute.useParams().siteSlug } />
			),
		} )
	)
);
