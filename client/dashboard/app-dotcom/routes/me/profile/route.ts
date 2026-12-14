import { createRoute } from '@tanstack/react-router';
import { dashboardRedirect } from '../../../../app/router/redirect';
import { meRoute } from '../route';

export const profileLegacyRedirectRoute = createRoute( {
	getParentRoute: () => meRoute,
	path: 'profile',
	beforeLoad: () => {
		throw dashboardRedirect( { to: '/me/account' } );
	},
} );
