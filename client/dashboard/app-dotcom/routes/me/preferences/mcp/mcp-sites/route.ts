import { queryClient, userSettingsQuery } from '@automattic/api-queries';
import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { preferencesMcpRoute } from '../route';

export const preferencesMcpSitesRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Manage MCP access by site' ),
			},
		],
	} ),
	getParentRoute: () => preferencesMcpRoute,
	path: 'mcp-sites',
	loader: async () => {
		await queryClient.ensureQueryData( userSettingsQuery() );
	},
} ).lazy( () =>
	import( '.' ).then( ( d ) =>
		createLazyRoute( 'preferences-mcp-sites' )( {
			component: d.default,
		} )
	)
);
