import { queryClient, userSettingsQuery } from '@automattic/api-queries';
import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { aiAgentsPermissionsRoute } from '../route';

export const aiAgentsPermissionsSitesRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Manage access by site' ),
			},
		],
	} ),
	getParentRoute: () => aiAgentsPermissionsRoute,
	path: 'sites',
	loader: async () => {
		await queryClient.ensureQueryData( userSettingsQuery() );
	},
} ).lazy( () =>
	import( '.' ).then( ( d ) =>
		createLazyRoute( 'ai-agents-permissions-sites' )( {
			component: d.default,
		} )
	)
);
