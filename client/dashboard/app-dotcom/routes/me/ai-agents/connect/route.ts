import { isAutomatticianQuery, queryClient, userSettingsQuery } from '@automattic/api-queries';
import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { aiAgentsRoute } from '../route';

export const aiAgentsConnectRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Connect an AI agent' ),
			},
		],
	} ),
	getParentRoute: () => aiAgentsRoute,
	path: 'connect',
	loader: async () => {
		await Promise.all( [
			queryClient.ensureQueryData( userSettingsQuery() ),
			queryClient.ensureQueryData( isAutomatticianQuery() ),
		] );
	},
} );

export const aiAgentsConnectIndexRoute = createRoute( {
	getParentRoute: () => aiAgentsConnectRoute,
	path: '/',
} ).lazy( () =>
	import( '.' ).then( ( d ) =>
		createLazyRoute( 'ai-agents-connect-index' )( {
			component: d.default,
		} )
	)
);
