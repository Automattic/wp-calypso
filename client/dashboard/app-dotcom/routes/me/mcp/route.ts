import { createRoute } from '@tanstack/react-router';
import { dashboardRedirect } from '../../../../app/router/redirect';
import { meRoute } from '../route';

/**
 * Returns the current path of an MCP screen, given its path below a former Access settings URL.
 */
export function getMcpLegacyRedirectPath( subpage?: string ) {
	switch ( subpage ) {
		case 'read':
			return '/me/agents/access/read';
		case 'write':
			return '/me/agents/access/write';
		case 'mcp-sites':
		case 'add-site':
			return '/me/agents/access/sites';
		case 'setup':
			return '/me/agents/connect/setup';
		default:
			return '/me/agents/access';
	}
}

export const mcpLegacyRedirectRoute = createRoute( {
	getParentRoute: () => meRoute,
	path: 'mcp',
	beforeLoad: () => {
		throw dashboardRedirect( { to: getMcpLegacyRedirectPath() } );
	},
} );

export const mcpLegacySubpageRedirectRoute = createRoute( {
	getParentRoute: () => meRoute,
	path: 'mcp/$',
	beforeLoad: ( { params } ) => {
		throw dashboardRedirect( { to: getMcpLegacyRedirectPath( params._splat ) } );
	},
} );
