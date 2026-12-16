import { activeAgencyQuery, queryClient, wooCountryRegionsQuery } from '@automattic/api-queries';
import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { hasApprovedDirectory } from '../../../../agency/partner-directory/lib';
import {
	PARTNER_DIRECTORY_DETAILS_SEGMENT,
	PARTNER_DIRECTORY_ROUTE,
} from '../../../../agency/partner-directory/paths';
import { redirectAsNotAllowed } from '../../../../app/router/redirect';
import { agencyPartnerDirectoryRoute } from '../route';

// `/partner-directory/details` – the agency's public profile details
export const agencyPartnerDirectoryDetailsRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Agency details' ),
			},
		],
	} ),
	getParentRoute: () => agencyPartnerDirectoryRoute,
	path: PARTNER_DIRECTORY_DETAILS_SEGMENT,
	beforeLoad: async ( { cause } ) => {
		if ( cause === 'preload' ) {
			return;
		}

		// Mirror the classic app: the profile details are only editable once a
		// directory was approved.
		const agency = await queryClient.ensureQueryData( activeAgencyQuery() );
		if ( ! hasApprovedDirectory( agency?.profile?.partner_directory_application ) ) {
			throw redirectAsNotAllowed( { to: PARTNER_DIRECTORY_ROUTE } );
		}
	},
	loader: () =>
		Promise.all( [
			queryClient.ensureQueryData( activeAgencyQuery() ),
			queryClient.ensureQueryData( wooCountryRegionsQuery() ),
		] ),
} ).lazy( () =>
	import( '../../../../agency/partner-directory/details' ).then( ( d ) =>
		createLazyRoute( 'agency-partner-directory-details' )( {
			component: d.default,
		} )
	)
);
