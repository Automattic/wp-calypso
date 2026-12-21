import { createRoute } from '@tanstack/react-router';
import { dashboardRedirect } from '../../../../app/router/redirect';
import { meRoute } from '../route';

export const mcpLegacyRedirectRoute = createRoute( {
	getParentRoute: () => meRoute,
	path: 'mcp',
	beforeLoad: () => {
		throw dashboardRedirect( { to: '/me/preferences/mcp' } );
	},
} );

export const mcpLegacySubpageRedirectRoute = createRoute( {
	getParentRoute: () => meRoute,
	path: 'mcp/$',
	beforeLoad: ( { params } ) => {
		switch ( params._splat ) {
			case 'read':
				throw dashboardRedirect( { to: '/me/preferences/mcp/read' } );
			case 'write':
				throw dashboardRedirect( { to: '/me/preferences/mcp/write' } );
			case 'mcp-sites':
			case 'add-site':
				throw dashboardRedirect( { to: '/me/preferences/mcp/mcp-sites' } );
			case 'setup':
				throw dashboardRedirect( { to: '/me/preferences/mcp/setup' } );
			default:
				throw dashboardRedirect( { to: '/me/preferences/mcp' } );
		}
	},
} );
