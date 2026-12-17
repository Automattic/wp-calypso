import {
	isAutomatticianQuery,
	queryClient,
	rawUserPreferencesQuery,
	userSettingsQuery,
} from '@automattic/api-queries';
import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { aiAgentsRoute } from '../route';

export const aiAgentsPermissionsRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Permissions' ),
			},
		],
	} ),
	getParentRoute: () => aiAgentsRoute,
	path: 'permissions',
	loader: async () => {
		await Promise.all( [
			queryClient.ensureQueryData( userSettingsQuery() ),
			// The MCP Tracks audience props read Automattician status on first render (view events).
			queryClient.ensureQueryData( isAutomatticianQuery() ),
		] );
	},
} );

export const aiAgentsPermissionsIndexRoute = createRoute( {
	getParentRoute: () => aiAgentsPermissionsRoute,
	path: '/',
	loader: () => queryClient.ensureQueryData( rawUserPreferencesQuery() ),
} ).lazy( () =>
	import( '.' ).then( ( d ) =>
		createLazyRoute( 'ai-agents-permissions-index' )( {
			component: d.default,
		} )
	)
);
