import { createRoute } from '@tanstack/react-router';
import { dashboardRedirect } from '../../../../../app/router/redirect';
import { getMcpLegacyRedirectPath } from '../../mcp/route';
import { preferencesRoute } from '../route';

export const preferencesMcpLegacyRedirectRoute = createRoute( {
	getParentRoute: () => preferencesRoute,
	path: 'mcp',
	beforeLoad: ( { location } ) => {
		throw dashboardRedirect( {
			to: getMcpLegacyRedirectPath(),
			search: true,
			hash: location.hash,
		} );
	},
} );

export const preferencesMcpLegacySubpageRedirectRoute = createRoute( {
	getParentRoute: () => preferencesRoute,
	path: 'mcp/$',
	beforeLoad: ( { params, location } ) => {
		throw dashboardRedirect( {
			to: getMcpLegacyRedirectPath( params._splat ),
			search: true,
			hash: location.hash,
		} );
	},
} );
