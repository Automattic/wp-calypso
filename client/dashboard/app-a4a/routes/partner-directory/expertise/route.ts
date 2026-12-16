import { activeAgencyQuery, queryClient } from '@automattic/api-queries';
import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { PARTNER_DIRECTORY_EXPERTISE_SEGMENT } from '../../../../agency/partner-directory/paths';
import { agencyPartnerDirectoryRoute } from '../route';

// `/partner-directory/expertise` – apply to or update the directory application
export const agencyPartnerDirectoryExpertiseRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Share your expertise' ),
			},
		],
	} ),
	getParentRoute: () => agencyPartnerDirectoryRoute,
	path: PARTNER_DIRECTORY_EXPERTISE_SEGMENT,
	loader: () => queryClient.ensureQueryData( activeAgencyQuery() ),
} ).lazy( () =>
	import( '../../../../agency/partner-directory/expertise' ).then( ( d ) =>
		createLazyRoute( 'agency-partner-directory-expertise' )( {
			component: d.default,
		} )
	)
);
