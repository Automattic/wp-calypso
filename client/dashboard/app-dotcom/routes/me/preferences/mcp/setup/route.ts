import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { mcpRoute } from '../route';

export const mcpSetupRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'MCP Client Setup' ),
			},
		],
	} ),
	getParentRoute: () => mcpRoute,
	path: 'setup',
} ).lazy( () =>
	import( '.' ).then( ( d ) =>
		createLazyRoute( 'mcp-setup' )( {
			component: d.default,
		} )
	)
);
