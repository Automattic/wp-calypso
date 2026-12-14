import { githubInstallationsQuery, queryClient } from '@automattic/api-queries';
import { createLazyRoute, createRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { siteRoute } from '../../../route';
import { siteSettingsRepositoriesRoute } from '../route';

export const siteSettingsRepositoriesConnectRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Connect repository' ),
			},
		],
	} ),
	getParentRoute: () => siteSettingsRepositoriesRoute,
	path: 'connect',
	loader: () => {
		queryClient.prefetchQuery( githubInstallationsQuery() );
	},
} ).lazy( () =>
	import( '.' ).then( ( d ) =>
		createLazyRoute( 'site-settings-repositories-connect' )( {
			component: () => <d.default siteSlug={ siteRoute.useParams().siteSlug } />,
		} )
	)
);
