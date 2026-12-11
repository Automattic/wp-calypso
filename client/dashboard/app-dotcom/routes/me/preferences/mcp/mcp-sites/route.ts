import { queryClient, userSettingsQuery } from '@automattic/api-queries';
import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { mcpRoute } from '../route';

export const mcpMcpSitesRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Manage MCP access by site' ),
			},
		],
	} ),
	getParentRoute: () => mcpRoute,
	path: 'mcp-sites',
	loader: async () => {
		await queryClient.ensureQueryData( userSettingsQuery() );
	},
} ).lazy( () =>
	import( '.' ).then( ( d ) =>
		createLazyRoute( 'mcp-mcp-sites' )( {
			component: d.default,
		} )
	)
);
