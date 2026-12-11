import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { securityRoute } from '../route';

export const securityPasswordRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Password' ),
			},
		],
	} ),
	getParentRoute: () => securityRoute,
	path: '/password',
} ).lazy( () =>
	import( '.' ).then( ( d ) =>
		createLazyRoute( 'security-password' )( {
			component: d.default,
		} )
	)
);
