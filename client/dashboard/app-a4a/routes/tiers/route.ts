import { activeAgencyQuery, queryClient } from '@automattic/api-queries';
import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { agencyRoute } from '../route';

// `/tiers` – agency tiers & benefits
export const agencyTiersRoute = createRoute( {
	staticData: { requiresAgencyCapability: 'a4a_read_agency_tier' },
	head: () => ( {
		meta: [
			{
				title: __( 'Agency tier' ),
			},
		],
	} ),
	getParentRoute: () => agencyRoute,
	path: 'tiers',
	loader: () => queryClient.ensureQueryData( activeAgencyQuery() ),
} ).lazy( () =>
	import( '../../../agency/tiers' ).then( ( d ) =>
		createLazyRoute( 'agency-tiers' )( {
			component: d.default,
		} )
	)
);
