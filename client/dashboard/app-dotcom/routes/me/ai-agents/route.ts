import { queryClient, userSettingsQuery } from '@automattic/api-queries';
import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { meRoute } from '../route';

export const aiAgentsRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'AI agents' ),
			},
		],
	} ),
	getParentRoute: () => meRoute,
	path: 'ai-agents',
} );

export const aiAgentsIndexRoute = createRoute( {
	getParentRoute: () => aiAgentsRoute,
	path: '/',
	loader: () => queryClient.ensureQueryData( userSettingsQuery() ),
} ).lazy( () =>
	import( '.' ).then( ( d ) =>
		createLazyRoute( 'ai-agents-index' )( {
			component: d.default,
		} )
	)
);
