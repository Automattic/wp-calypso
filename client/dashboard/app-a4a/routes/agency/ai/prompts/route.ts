import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { mcpRoute } from '../route';

export const mcpStarterPromptsRoute = createRoute( {
	head: () => ( { meta: [ { title: __( 'Starter prompts' ) } ] } ),
	getParentRoute: () => mcpRoute,
	path: 'prompts',
} ).lazy( () =>
	import( '../../../../../agency/resources/mcp/starter-prompts' ).then( ( d ) =>
		createLazyRoute( 'resources-mcp-prompts' )( { component: d.default } )
	)
);
