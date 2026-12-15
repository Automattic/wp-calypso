import { queryClient, userSettingsQuery } from '@automattic/api-queries';
import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { preferencesMcpRoute } from '../route';

export const preferencesMcpReadRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Read' ),
			},
		],
	} ),
	getParentRoute: () => preferencesMcpRoute,
	path: 'read',
	loader: async () => {
		await queryClient.ensureQueryData( userSettingsQuery() );
	},
} ).lazy( () =>
	import( '.' ).then( ( d ) =>
		createLazyRoute( 'preferences-mcp-read' )( {
			component: d.default,
		} )
	)
);
