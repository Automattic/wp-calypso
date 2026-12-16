import { createRoute } from '@tanstack/react-router';
import { dashboardRedirect } from '../../../app/router/redirect';
import { agencyRoute } from '../route';

// The page used to live at `/amplify`, and its reports at `/amplify/reports`.
export const agencyAmplifyLegacyRedirectRoute = createRoute( {
	staticData: { requiresAgencyCapability: 'a4a_read_amplify' },
	getParentRoute: () => agencyRoute,
	path: 'amplify',
	beforeLoad: () => {
		throw dashboardRedirect( { to: '/prospect-reports' } );
	},
} );

export const agencyAmplifyLegacySubpageRedirectRoute = createRoute( {
	staticData: { requiresAgencyCapability: 'a4a_read_amplify' },
	getParentRoute: () => agencyRoute,
	path: 'amplify/$',
	beforeLoad: () => {
		throw dashboardRedirect( { to: '/prospect-reports' } );
	},
} );
