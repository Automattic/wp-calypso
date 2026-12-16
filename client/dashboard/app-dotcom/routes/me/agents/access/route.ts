import { isAutomatticianQuery, queryClient, userSettingsQuery } from '@automattic/api-queries';
import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { agentsRoute } from '../route';

export const agentsAccessRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Access settings' ),
			},
		],
	} ),
	getParentRoute: () => agentsRoute,
	path: 'access',
	loader: async () => {
		await Promise.all( [
			queryClient.ensureQueryData( userSettingsQuery() ),
			// The MCP Tracks audience props read Automattician status on first render (view events).
			queryClient.ensureQueryData( isAutomatticianQuery() ),
		] );
	},
} );

export const agentsAccessIndexRoute = createRoute( {
	getParentRoute: () => agentsAccessRoute,
	path: '/',
} ).lazy( () =>
	import( '.' ).then( ( d ) =>
		createLazyRoute( 'agents-access-index' )( {
			component: d.default,
		} )
	)
);
