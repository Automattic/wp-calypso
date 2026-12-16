import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { PARTNER_DIRECTORY_LEAD_MATCHING_PREFERENCES_SEGMENT } from '../../../../../agency/partner-directory/paths';
import { agencyPartnerDirectoryLeadMatchingRoute } from '../route';

// `/partner-directory/lead-matching/preferences` – every lead matching question on one page
export const agencyPartnerDirectoryLeadMatchingPreferencesRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Lead matching preferences' ),
			},
		],
	} ),
	getParentRoute: () => agencyPartnerDirectoryLeadMatchingRoute,
	path: PARTNER_DIRECTORY_LEAD_MATCHING_PREFERENCES_SEGMENT,
} ).lazy( () =>
	import( '../../../../../agency/partner-directory/lead-matching/preferences' ).then( ( d ) =>
		createLazyRoute( 'agency-partner-directory-lead-matching-preferences' )( {
			component: d.default,
		} )
	)
);
