import {
	isAutomatticianQuery,
	queryClient,
	rawUserPreferencesQuery,
	userSettingsQuery,
} from '@automattic/api-queries';
import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { preferencesRoute } from '../route';

export const preferencesMcpRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'AI and MCP' ),
			},
		],
	} ),
	getParentRoute: () => preferencesRoute,
	path: 'mcp',
	loader: async () => {
		await Promise.all( [
			queryClient.ensureQueryData( userSettingsQuery() ),
			// The MCP Tracks audience props read Automattician status on first render (view events).
			queryClient.ensureQueryData( isAutomatticianQuery() ),
		] );
	},
} );

export const preferencesMcpIndexRoute = createRoute( {
	getParentRoute: () => preferencesMcpRoute,
	path: '/',
	loader: () => queryClient.ensureQueryData( rawUserPreferencesQuery() ),
} ).lazy( () =>
	import( '.' ).then( ( d ) =>
		createLazyRoute( 'preferences-mcp-index' )( {
			component: d.default,
		} )
	)
);
