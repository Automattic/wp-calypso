import { queryClient, userSettingsQuery } from '@automattic/api-queries';
import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { agentsMcpRoute } from '../route';

export const agentsMcpSitesRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Manage MCP access by site' ),
			},
		],
	} ),
	getParentRoute: () => agentsMcpRoute,
	path: 'mcp-sites',
	loader: async () => {
		await queryClient.ensureQueryData( userSettingsQuery() );
	},
} ).lazy( () =>
	import( '.' ).then( ( d ) =>
		createLazyRoute( 'agents-mcp-sites' )( {
			component: d.default,
		} )
	)
);
