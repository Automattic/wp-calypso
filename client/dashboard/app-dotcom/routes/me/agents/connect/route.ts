import { isAutomatticianQuery, queryClient, userSettingsQuery } from '@automattic/api-queries';
import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { agentsRoute } from '../route';

export const agentsConnectRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Connect your agent' ),
			},
		],
	} ),
	getParentRoute: () => agentsRoute,
	path: 'connect',
	loader: async () => {
		await Promise.all( [
			queryClient.ensureQueryData( userSettingsQuery() ),
			queryClient.ensureQueryData( isAutomatticianQuery() ),
		] );
	},
} );

export const agentsConnectIndexRoute = createRoute( {
	getParentRoute: () => agentsConnectRoute,
	path: '/',
} ).lazy( () =>
	import( '.' ).then( ( d ) =>
		createLazyRoute( 'agents-connect-index' )( {
			component: d.default,
		} )
	)
);
