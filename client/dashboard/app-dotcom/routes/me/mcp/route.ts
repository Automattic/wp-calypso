import { createRoute } from '@tanstack/react-router';
import { dashboardRedirect } from '../../../../app/router/redirect';
import { meRoute } from '../route';

/**
 * Returns the current path of an MCP screen, given its path below a former MCP settings URL.
 */
export function getMcpLegacyRedirectPath( subpage?: string ) {
	switch ( subpage ) {
		case 'read':
			return '/me/ai-agents/permissions/read';
		case 'write':
			return '/me/ai-agents/permissions/write';
		case 'mcp-sites':
		case 'add-site':
			return '/me/ai-agents/permissions/sites';
		case 'setup':
			return '/me/ai-agents/connect/setup';
		default:
			return '/me/ai-agents/permissions';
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
