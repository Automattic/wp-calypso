import { activeAgencyQuery, queryClient } from '@automattic/api-queries';
import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import {
	canOpenAgencyDashboardPage,
	canSwitchAgencyDashboard,
} from '../../../../agency/lib/dashboard-opt-in';
import { redirectAsNotAllowed } from '../../../../app/router/redirect';
import { agencyRoute } from '../../route';

// `/agency/dashboard` – which dashboard the agency uses; only the owner can change it. Agencies
// that can't switch see only the feedback form here.
export const agencyDashboardOptInRoute = createRoute( {
	head: ( { loaderData }: { loaderData?: { canSwitch: boolean } } ) => ( {
		meta: [
			{ title: loaderData?.canSwitch === false ? __( 'Feedback' ) : __( 'Classic dashboard' ) },
		],
	} ),
	getParentRoute: () => agencyRoute,
	path: 'agency/dashboard',
	beforeLoad: async ( { cause } ) => {
		if ( cause === 'preload' ) {
			return;
		}

		const agency = await queryClient.ensureQueryData( activeAgencyQuery() );
		if ( ! canOpenAgencyDashboardPage( agency ) ) {
			throw redirectAsNotAllowed( { to: '/overview' } );
		}
	},
	loader: async () => ( {
		canSwitch: canSwitchAgencyDashboard( await queryClient.ensureQueryData( activeAgencyQuery() ) ),
	} ),
} ).lazy( () =>
	import( '../../../../agency/dashboard-opt-in' ).then( ( d ) =>
		createLazyRoute( 'agency-dashboard-opt-in' )( {
			component: d.default,
		} )
	)
);
