import { legacyContactsQuery, queryClient } from '@automattic/api-queries';
import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { securityRoute } from '../route';

export const securityLegacyContactRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Legacy contact' ),
			},
		],
	} ),
	getParentRoute: () => securityRoute,
	path: '/legacy-contact',
	loader: () => queryClient.ensureQueryData( legacyContactsQuery() ),
} );

export const securityLegacyContactIndexRoute = createRoute( {
	getParentRoute: () => securityLegacyContactRoute,
	path: '/',
} ).lazy( () =>
	import( '.' ).then( ( d ) =>
		createLazyRoute( 'security-legacy-contact-index' )( {
			component: d.default,
		} )
	)
);
