import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { agentsConnectRoute } from '../route';

export const agentsConnectSetupRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'MCP Client Setup' ),
			},
		],
	} ),
	getParentRoute: () => agentsConnectRoute,
	path: 'setup',
} ).lazy( () =>
	import( '.' ).then( ( d ) =>
		createLazyRoute( 'agents-connect-setup' )( {
			component: d.default,
		} )
	)
);
