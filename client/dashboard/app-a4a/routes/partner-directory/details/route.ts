import { activeAgencyQuery, queryClient, wooCountryRegionsQuery } from '@automattic/api-queries';
import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import {
	PARTNER_DIRECTORY_DETAILS_SEGMENT,
	PARTNER_DIRECTORY_ROUTE,
} from '../../../../agency/partner-directory/paths';
import { hasApprovedDirectory } from '../../../../agency/partner-directory/utils/partner-directory';
import { redirectAsNotAllowed } from '../../../../app/router/redirect';
import { partnerDirectoryRoute } from '../route';

// `/partner-directory/details` – the agency's public profile details
export const partnerDirectoryDetailsRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Agency details' ),
			},
		],
	} ),
	getParentRoute: () => partnerDirectoryRoute,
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
	import( '.' ).then( ( d ) =>
		createLazyRoute( 'partner-directory-details' )( {
			component: d.default,
		} )
	)
);
