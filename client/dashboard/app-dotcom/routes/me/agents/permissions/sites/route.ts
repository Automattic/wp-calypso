import { queryClient, userSettingsQuery } from '@automattic/api-queries';
import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { agentsPermissionsRoute } from '../route';

export const agentsPermissionsSitesRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Manage access by site' ),
			},
		],
	} ),
	getParentRoute: () => agentsPermissionsRoute,
	path: 'sites',
	loader: async () => {
		await queryClient.ensureQueryData( userSettingsQuery() );
	},
} ).lazy( () =>
	import( '.' ).then( ( d ) =>
		createLazyRoute( 'agents-permissions-sites' )( {
			component: d.default,
		} )
	)
);
