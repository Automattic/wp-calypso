import { isAutomatticianQuery, queryClient, userSettingsQuery } from '@automattic/api-queries';
import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { agentsRoute } from '../route';

export const agentsPermissionsRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Agent permissions' ),
			},
		],
	} ),
	getParentRoute: () => agentsRoute,
	path: 'permissions',
	loader: async () => {
		await Promise.all( [
			queryClient.ensureQueryData( userSettingsQuery() ),
			// The MCP Tracks audience props read Automattician status on first render (view events).
			queryClient.ensureQueryData( isAutomatticianQuery() ),
		] );
	},
} );

export const agentsPermissionsIndexRoute = createRoute( {
	getParentRoute: () => agentsPermissionsRoute,
	path: '/',
} ).lazy( () =>
	import( '.' ).then( ( d ) =>
		createLazyRoute( 'agents-permissions-index' )( {
			component: d.default,
		} )
	)
);
