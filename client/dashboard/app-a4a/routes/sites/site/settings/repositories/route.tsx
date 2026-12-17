import {
	codeDeploymentsQuery,
	githubInstallationsQuery,
	queryClient,
	siteBySlugQuery,
} from '@automattic/api-queries';
import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { agencySiteRoute } from '../../route';
import { agencySiteSettingsRoute } from '../route';

export const agencySiteSettingsRepositoriesRoute = createRoute( {
	staticData: { requiresSiteTypeSupport: 'settingsServer' },
	head: () => ( { meta: [ { title: __( 'Repositories' ) } ] } ),
	getParentRoute: () => agencySiteSettingsRoute,
	path: 'repositories',
} );

export const agencySiteSettingsRepositoriesIndexRoute = createRoute( {
	getParentRoute: () => agencySiteSettingsRepositoriesRoute,
	path: '/',
	loader: async ( { params: { siteSlug } } ) => {
		queryClient.prefetchQuery( githubInstallationsQuery() );
		const site = await queryClient.ensureQueryData( siteBySlugQuery( siteSlug ) );
		queryClient.prefetchQuery( codeDeploymentsQuery( site.ID ) );
	},
} ).lazy( () =>
	import( '../../../../../../app-dotcom/routes/sites/site/settings/repositories' ).then( ( d ) =>
		createLazyRoute( 'agency-site-settings-repositories-index' )( {
			component: () => <d.default siteSlug={ agencySiteRoute.useParams().siteSlug } />,
		} )
	)
);
