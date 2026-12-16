import { queryClient, userSettingsQuery } from '@automattic/api-queries';
import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { agentsAccessRoute } from '../route';

export const agentsAccessSitesRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Manage access by site' ),
			},
		],
	} ),
	getParentRoute: () => agentsAccessRoute,
	path: 'sites',
	loader: async () => {
		await queryClient.ensureQueryData( userSettingsQuery() );
	},
} ).lazy( () =>
	import( '.' ).then( ( d ) =>
		createLazyRoute( 'agents-access-sites' )( {
			component: d.default,
		} )
	)
);
