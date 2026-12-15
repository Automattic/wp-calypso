import { createRoute } from '@tanstack/react-router';
import { dashboardRedirect } from '../../../../../app/router/redirect';
import { getMcpLegacyRedirectPath } from '../../mcp/route';
import { preferencesRoute } from '../route';

export const preferencesMcpLegacyRedirectRoute = createRoute( {
	getParentRoute: () => preferencesRoute,
	path: 'mcp',
	beforeLoad: () => {
		throw dashboardRedirect( { to: getMcpLegacyRedirectPath() } );
	},
} );

export const preferencesMcpLegacySubpageRedirectRoute = createRoute( {
	getParentRoute: () => preferencesRoute,
	path: 'mcp/$',
	beforeLoad: ( { params } ) => {
		throw dashboardRedirect( { to: getMcpLegacyRedirectPath( params._splat ) } );
	},
} );
