import { legacyContactQuery, legacyContactsQuery, queryClient } from '@automattic/api-queries';
import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { securityLegacyContactRoute } from '../route';

export const securityLegacyContactPrintRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Legacy contact' ),
			},
		],
	} ),
	getParentRoute: () => securityLegacyContactRoute,
	path: '/print',
	loader: async () => {
		const [ contact ] = await queryClient.ensureQueryData( legacyContactsQuery() );
		if ( contact ) {
			// The access key shown on this page is only returned by the
			// single-contact endpoint, so prefetch it here.
			await queryClient.ensureQueryData( legacyContactQuery( contact.legacy_contact_id ) );
		}
	},
} ).lazy( () =>
	import( '.' ).then( ( d ) =>
		createLazyRoute( 'security-legacy-contact-print' )( {
			component: d.default,
		} )
	)
);
