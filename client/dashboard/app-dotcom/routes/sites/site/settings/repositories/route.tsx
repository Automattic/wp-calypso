import {
	codeDeploymentsQuery,
	githubInstallationsQuery,
	siteBySlugQuery,
	queryClient,
} from '@automattic/api-queries';
import { createLazyRoute, createRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { siteRoute } from '../../route';
import { siteSettingsRoute } from '../route';

export const siteSettingsRepositoriesRoute = createRoute( {
	staticData: { requiresSiteTypeSupport: 'settingsServer' },
	head: () => ( {
		meta: [
			{
				title: __( 'Repositories' ),
			},
		],
	} ),
	getParentRoute: () => siteSettingsRoute,
	path: 'repositories',
} );

export const siteSettingsRepositoriesIndexRoute = createRoute( {
	getParentRoute: () => siteSettingsRepositoriesRoute,
	path: '/',
	loader: async ( { params: { siteSlug } } ) => {
		queryClient.prefetchQuery( githubInstallationsQuery() );
		const site = await queryClient.ensureQueryData( siteBySlugQuery( siteSlug ) );
		queryClient.prefetchQuery( codeDeploymentsQuery( site.ID ) );
	},
} ).lazy( () =>
	import( '.' ).then( ( d ) =>
		createLazyRoute( 'site-settings-repositories-index' )( {
			component: () => <d.default siteSlug={ siteRoute.useParams().siteSlug } />,
		} )
	)
);
