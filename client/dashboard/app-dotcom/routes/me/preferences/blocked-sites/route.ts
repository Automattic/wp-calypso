import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { preferencesRoute } from '../route';

export const blockedSitesRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Blocked sites' ),
			},
		],
	} ),
	getParentRoute: () => preferencesRoute,
	path: 'blocked-sites',
} ).lazy( () =>
	import( '.' ).then( ( d ) =>
		createLazyRoute( 'blocked-sites' )( {
			component: d.default,
		} )
	)
);
