import { createRoute } from '@tanstack/react-router';
import { dashboardRedirect } from '../../../../app/router/redirect';
import { meRoute } from '../route';

export const agentLegacyRedirectRoute = createRoute( {
	getParentRoute: () => meRoute,
	path: 'agent',
	beforeLoad: ( { location } ) => {
		throw dashboardRedirect( {
			to: '/me/ai-agents/wordpress-agent',
			search: true,
			hash: location.hash,
			replace: true,
		} );
	},
} );
