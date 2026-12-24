import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { securityRoute } from '../route';

export const securityQrLoginRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Sign in to mobile app' ),
			},
		],
	} ),
	getParentRoute: () => securityRoute,
	path: '/qr-login',
} ).lazy( () =>
	import( '.' ).then( ( d ) =>
		createLazyRoute( 'security-qr-login' )( {
			component: d.default,
		} )
	)
);
