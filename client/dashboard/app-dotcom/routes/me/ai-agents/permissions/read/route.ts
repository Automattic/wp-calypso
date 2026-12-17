import { queryClient, userSettingsQuery } from '@automattic/api-queries';
import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { aiAgentsPermissionsRoute } from '../route';

export const aiAgentsPermissionsReadRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Read' ),
			},
		],
	} ),
	getParentRoute: () => aiAgentsPermissionsRoute,
	path: 'read',
	loader: async () => {
		await queryClient.ensureQueryData( userSettingsQuery() );
	},
} ).lazy( () =>
	import( '.' ).then( ( d ) =>
		createLazyRoute( 'ai-agents-permissions-read' )( {
			component: d.default,
		} )
	)
);
