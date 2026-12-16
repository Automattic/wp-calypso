import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { ensureMcpSettings, mcpRoute } from '../route';

export const mcpReadToolsRoute = createRoute( {
	head: () => ( { meta: [ { title: __( 'Read' ) } ] } ),
	getParentRoute: () => mcpRoute,
	path: 'read',
	loader: ensureMcpSettings,
} ).lazy( () =>
	import( '../../../../../agency/resources/mcp/read-tools' ).then( ( d ) =>
		createLazyRoute( 'resources-mcp-read' )( { component: d.default } )
	)
);
