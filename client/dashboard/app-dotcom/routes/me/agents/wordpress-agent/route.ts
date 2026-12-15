import { isAutomatticianQuery, queryClient } from '@automattic/api-queries';
import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { agentsRoute } from '../route';

export const agentsWordPressAgentRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'WordPress Agent' ),
			},
		],
	} ),
	getParentRoute: () => agentsRoute,
	path: 'wordpress-agent',
	loader: async () => queryClient.ensureQueryData( isAutomatticianQuery() ),
} ).lazy( () =>
	import( '.' ).then( ( d ) =>
		createLazyRoute( 'agents-wordpress-agent' )( {
			component: d.default,
		} )
	)
);
