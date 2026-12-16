import { queryClient, userSettingsQuery } from '@automattic/api-queries';
import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { aiAgentsPermissionsRoute } from '../route';

export const aiAgentsPermissionsWriteRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Write' ),
			},
		],
	} ),
	getParentRoute: () => aiAgentsPermissionsRoute,
	path: 'write',
	loader: async () => {
		await queryClient.ensureQueryData( userSettingsQuery() );
	},
} ).lazy( () =>
	import( '.' ).then( ( d ) =>
		createLazyRoute( 'ai-agents-permissions-write' )( {
			component: d.default,
		} )
	)
);
