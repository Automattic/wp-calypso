import { createRoute } from '@tanstack/react-router';
import { dashboardRedirect } from '../../../../app/router/redirect';
import { meRoute } from '../route';

export const blockedSitesLegacyRedirectRoute = createRoute( {
	getParentRoute: () => meRoute,
	path: 'blocked-sites',
	beforeLoad: () => {
		throw dashboardRedirect( { to: '/me/preferences/blocked-sites' } );
	},
} );
