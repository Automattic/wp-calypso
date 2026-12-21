import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { securityRoute } from '../route';

export const securitySocialLoginsRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Social logins' ),
			},
		],
	} ),
	getParentRoute: () => securityRoute,
	path: '/social-logins',
} ).lazy( () =>
	import( '.' ).then( ( d ) =>
		createLazyRoute( 'security-social-logins' )( {
			component: d.default,
		} )
	)
);
