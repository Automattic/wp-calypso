import { activeAgencyQuery, queryClient } from '@automattic/api-queries';
import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { PARTNER_DIRECTORY_ROUTE } from '../../../agency/partner-directory/paths';
import { agencyRoute } from '../route';

// `/partner-directory` – layout that shows the tier upsell to agencies
// below Agency Partner
export const agencyPartnerDirectoryRoute = createRoute( {
	staticData: { requiresAgencyCapability: 'a4a_read_partner_directory' },
	head: () => ( {
		meta: [
			{
				title: __( 'Partner Directories' ),
			},
		],
	} ),
	getParentRoute: () => agencyRoute,
	path: PARTNER_DIRECTORY_ROUTE,
	loader: () => queryClient.ensureQueryData( activeAgencyQuery() ),
} ).lazy( () =>
	import( '../../../agency/partner-directory/layout' ).then( ( d ) =>
		createLazyRoute( 'agency-partner-directory-layout' )( {
			component: d.default,
		} )
	)
);

export const agencyPartnerDirectoryIndexRoute = createRoute( {
	getParentRoute: () => agencyPartnerDirectoryRoute,
	path: '/',
	loader: () => queryClient.ensureQueryData( activeAgencyQuery() ),
} ).lazy( () =>
	import( '../../../agency/partner-directory' ).then( ( d ) =>
		createLazyRoute( 'agency-partner-directory' )( {
			component: d.default,
		} )
	)
);
