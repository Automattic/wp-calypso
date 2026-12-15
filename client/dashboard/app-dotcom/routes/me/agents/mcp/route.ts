import { isAutomatticianQuery, queryClient, userSettingsQuery } from '@automattic/api-queries';
import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { agentsRoute } from '../route';

export const agentsMcpRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'MCP settings' ),
			},
		],
	} ),
	getParentRoute: () => agentsRoute,
	path: 'mcp',
	loader: async () => {
		await Promise.all( [
			queryClient.ensureQueryData( userSettingsQuery() ),
			// The MCP Tracks audience props read Automattician status on first render (view events).
			queryClient.ensureQueryData( isAutomatticianQuery() ),
		] );
	},
} );

export const agentsMcpIndexRoute = createRoute( {
	getParentRoute: () => agentsMcpRoute,
	path: '/',
} ).lazy( () =>
	import( '.' ).then( ( d ) =>
		createLazyRoute( 'agents-mcp-index' )( {
			component: d.default,
		} )
	)
);
