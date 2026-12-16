import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { aiAgentsConnectRoute } from '../route';

export const aiAgentsConnectSetupRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'MCP Client Setup' ),
			},
		],
	} ),
	getParentRoute: () => aiAgentsConnectRoute,
	path: 'setup',
} ).lazy( () =>
	import( '.' ).then( ( d ) =>
		createLazyRoute( 'ai-agents-connect-setup' )( {
			component: d.default,
		} )
	)
);
