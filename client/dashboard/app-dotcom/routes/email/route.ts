import { createRoute } from '@tanstack/react-router';
import { dashboardRedirect } from '../../../app/router/redirect';
import { rootRoute } from '../../../app/router/root';
import { emailsRoute } from '../emails/route';

export const emailRedirectRoute = createRoute( {
	getParentRoute: () => rootRoute,
	path: 'email',
	beforeLoad: ( { location } ) => {
		throw dashboardRedirect( {
			to: emailsRoute.fullPath,
			search: true,
			hash: location.hash,
			replace: true,
		} );
	},
} );
