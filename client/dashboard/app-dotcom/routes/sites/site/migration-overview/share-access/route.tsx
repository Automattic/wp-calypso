import { siteBySlugQuery, queryClient } from '@automattic/api-queries';
import { createLazyRoute, createRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { dashboardRedirect } from '../../../../../../app/router/redirect';
import { isAssistedWordPressMigration } from '../../../../../../utils/site-status';
import { siteRoute } from '../../route';
import { siteMigrationOverviewRoute } from '../route';

export const siteMigrationOverviewShareAccessRoute = createRoute( {
	head: () => ( { meta: [ { title: __( 'Share access' ) } ] } ),
	getParentRoute: () => siteRoute,
	path: 'migration-overview/share-access',
	staticData: { isFullscreen: true },
	beforeLoad: async ( { cause, params: { siteSlug } } ) => {
		if ( cause === 'preload' ) {
			return;
		}

		const site = await queryClient
			.fetchQuery( { ...siteBySlugQuery( siteSlug ), staleTime: 0 } )
			.catch( () => undefined );
		if (
			! site ||
			! isAssistedWordPressMigration( site ) ||
			site.site_migration.status_v2 !== 'pending'
		) {
			throw dashboardRedirect( { to: siteMigrationOverviewRoute.fullPath, params: { siteSlug } } );
		}
	},
} ).lazy( () =>
	import( '.' ).then( ( d ) =>
		createLazyRoute( 'site-migration-overview-share-access' )( {
			component: () => <d.default siteSlug={ siteRoute.useParams().siteSlug } />,
		} )
	)
);
