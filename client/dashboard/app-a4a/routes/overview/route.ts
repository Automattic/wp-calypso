import { activeAgencyQuery, agencyAnnouncementsQuery, queryClient } from '@automattic/api-queries';
import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { agencyRoute } from '../route';

// `/overview` – agency overview
export const agencyOverviewRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Agency Overview' ),
			},
		],
	} ),
	getParentRoute: () => agencyRoute,
	path: 'overview',
	loader: async () => {
		const agency = await queryClient.ensureQueryData( activeAgencyQuery() );
		if ( ! agency?.id ) {
			return;
		}
		// Loaded up front so News and updates doesn't push the cards below it down when
		// it arrives. It's optional, so a failure leaves the module hidden, not the page.
		await queryClient
			.ensureQueryData( agencyAnnouncementsQuery( agency.id ) )
			.catch( () => undefined );
	},
} ).lazy( () =>
	import( '../../../agency/overview' ).then( ( d ) =>
		createLazyRoute( 'agency-overview' )( {
			component: d.default,
		} )
	)
);
