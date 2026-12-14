import { connectedApplicationsQuery, queryClient } from '@automattic/api-queries';
import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { securityRoute } from '../route';

export const securityConnectedAppsRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Connected applications' ),
			},
		],
	} ),
	getParentRoute: () => securityRoute,
	path: '/connected-apps',
	loader: () => queryClient.ensureQueryData( connectedApplicationsQuery() ),
} ).lazy( () =>
	import( '.' ).then( ( d ) =>
		createLazyRoute( 'security-connected-apps' )( {
			component: d.default,
		} )
	)
);
