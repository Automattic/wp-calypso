import { isAutomatticianQuery, queryClient } from '@automattic/api-queries';
import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { aiAgentsRoute } from '../route';

export const aiAgentsWordPressAgentRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'WordPress Agent' ),
			},
		],
	} ),
	getParentRoute: () => aiAgentsRoute,
	path: 'wordpress-agent',
	loader: async () => queryClient.ensureQueryData( isAutomatticianQuery() ),
} ).lazy( () =>
	import( '.' ).then( ( d ) =>
		createLazyRoute( 'ai-agents-wordpress-agent' )( {
			component: d.default,
		} )
	)
);
