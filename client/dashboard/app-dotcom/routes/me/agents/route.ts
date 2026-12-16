import { queryClient, userSettingsQuery } from '@automattic/api-queries';
import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { meRoute } from '../route';

export const agentsRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'AI agents' ),
			},
		],
	} ),
	getParentRoute: () => meRoute,
	path: 'agents',
} );

export const agentsIndexRoute = createRoute( {
	getParentRoute: () => agentsRoute,
	path: '/',
	loader: () => queryClient.ensureQueryData( userSettingsQuery() ),
} ).lazy( () =>
	import( '.' ).then( ( d ) =>
		createLazyRoute( 'agents-index' )( {
			component: d.default,
		} )
	)
);
