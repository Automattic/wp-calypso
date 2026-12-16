import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { agencyRoute } from '../route';

// `/exclusive-offers` – partner offers (Refer / Resell)
export const exclusiveOffersRoute = createRoute( {
	staticData: { requiresAgencyCapability: 'a4a_read_exclusive_offers' },
	head: () => ( {
		meta: [
			{
				title: __( 'Exclusive offers' ),
			},
		],
	} ),
	getParentRoute: () => agencyRoute,
	path: 'exclusive-offers',
} ).lazy( () =>
	import( '../../../agency/marketplace/exclusive-offers' ).then( ( d ) =>
		createLazyRoute( 'exclusive-offers' )( {
			component: d.default,
		} )
	)
);
