import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { PARTNER_DIRECTORY_LEAD_MATCHING_PREFERENCES_SEGMENT } from '../../../../../agency/partner-directory/paths';
import { partnerDirectoryLeadMatchingRoute } from '../route';

// `/partner-directory/lead-matching/preferences` – every lead matching question on one page
export const partnerDirectoryLeadMatchingPreferencesRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Lead matching preferences' ),
			},
		],
	} ),
	getParentRoute: () => partnerDirectoryLeadMatchingRoute,
	path: PARTNER_DIRECTORY_LEAD_MATCHING_PREFERENCES_SEGMENT,
} ).lazy( () =>
	import( '.' ).then( ( d ) =>
		createLazyRoute( 'partner-directory-lead-matching-preferences' )( {
			component: d.default,
		} )
	)
);
