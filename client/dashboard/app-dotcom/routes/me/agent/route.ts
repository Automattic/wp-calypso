import { isAutomatticianQuery, queryClient } from '@automattic/api-queries';
import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { meRoute } from '../route';

export const agentRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'WordPress Agent' ),
			},
		],
	} ),
	getParentRoute: () => meRoute,
	path: 'agent',
	loader: async () => queryClient.ensureQueryData( isAutomatticianQuery() ),
} ).lazy( () =>
	import( '.' ).then( ( d ) =>
		createLazyRoute( 'agent' )( {
			component: d.default,
		} )
	)
);
