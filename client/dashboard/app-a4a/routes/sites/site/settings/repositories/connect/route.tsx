import { githubInstallationsQuery, queryClient } from '@automattic/api-queries';
import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { agencySiteRoute } from '../../../route';
import { agencySiteSettingsRepositoriesRoute } from '../route';

export const agencySiteSettingsRepositoriesConnectRoute = createRoute( {
	head: () => ( { meta: [ { title: __( 'Connect repository' ) } ] } ),
	getParentRoute: () => agencySiteSettingsRepositoriesRoute,
	path: 'connect',
	loader: () => {
		queryClient.prefetchQuery( githubInstallationsQuery() );
	},
} ).lazy( () =>
	import( '../../../../../../../app-dotcom/routes/sites/site/settings/repositories/connect' ).then(
		( d ) =>
			createLazyRoute( 'agency-site-settings-repositories-connect' )( {
				component: () => <d.default siteSlug={ agencySiteRoute.useParams().siteSlug } />,
			} )
	)
);
