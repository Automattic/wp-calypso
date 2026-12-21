import { createRoute } from '@tanstack/react-router';
import { dashboardRedirect } from '../../../../app/router/redirect';
import { meRoute } from '../route';

export const privacyLegacyRedirectRoute = createRoute( {
	getParentRoute: () => meRoute,
	path: 'privacy',
	beforeLoad: () => {
		throw dashboardRedirect( { to: '/me/preferences/privacy' } );
	},
} );
