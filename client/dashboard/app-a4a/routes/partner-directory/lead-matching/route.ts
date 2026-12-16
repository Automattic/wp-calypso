import { activeAgencyQuery, agencyLeadMatchingQuery, queryClient } from '@automattic/api-queries';
import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { hasApprovedDirectory } from '../../../../agency/partner-directory/lib';
import {
	PARTNER_DIRECTORY_LEAD_MATCHING_SEGMENT,
	PARTNER_DIRECTORY_ROUTE,
} from '../../../../agency/partner-directory/paths';
import { redirectAsNotAllowed } from '../../../../app/router/redirect';
import { agencyPartnerDirectoryRoute } from '../route';

// `/partner-directory/lead-matching` – the preferences Hire an Expert
// matches clients against. Like the profile details, only open once a
// directory was approved.
export const agencyPartnerDirectoryLeadMatchingRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Lead matching' ),
			},
		],
	} ),
	getParentRoute: () => agencyPartnerDirectoryRoute,
	path: PARTNER_DIRECTORY_LEAD_MATCHING_SEGMENT,
	beforeLoad: async ( { cause } ) => {
		if ( cause === 'preload' ) {
			return;
		}

		const agency = await queryClient.ensureQueryData( activeAgencyQuery() );
		if ( ! hasApprovedDirectory( agency?.profile?.partner_directory_application ) ) {
			throw redirectAsNotAllowed( { to: PARTNER_DIRECTORY_ROUTE } );
		}
	},
	loader: async () => {
		const agency = await queryClient.ensureQueryData( activeAgencyQuery() );
		if ( agency?.id ) {
			await queryClient.ensureQueryData( agencyLeadMatchingQuery( agency.id ) );
		}
	},
} );

export const agencyPartnerDirectoryLeadMatchingIndexRoute = createRoute( {
	getParentRoute: () => agencyPartnerDirectoryLeadMatchingRoute,
	path: '/',
} ).lazy( () =>
	import( '../../../../agency/partner-directory/lead-matching' ).then( ( d ) =>
		createLazyRoute( 'agency-partner-directory-lead-matching' )( {
			component: d.default,
		} )
	)
);
