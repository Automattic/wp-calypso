import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { ensureMcpSettings, mcpRoute } from '../route';

export const mcpWriteToolsRoute = createRoute( {
	head: () => ( { meta: [ { title: __( 'Write' ) } ] } ),
	getParentRoute: () => mcpRoute,
	path: 'write',
	loader: ensureMcpSettings,
} ).lazy( () =>
	import( '../../../../../agency/resources/mcp/write-tools' ).then( ( d ) =>
		createLazyRoute( 'resources-mcp-write' )( { component: d.default } )
	)
);
