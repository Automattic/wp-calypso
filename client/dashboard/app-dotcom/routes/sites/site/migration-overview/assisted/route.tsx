import { siteBySlugQuery, queryClient } from '@automattic/api-queries';
import { createLazyRoute, createRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { dashboardRedirect } from '../../../../../../app/router/redirect';
import { isWordPressMigration } from '../../../../../../utils/site-status';
import { siteRoute } from '../../route';
import { siteMigrationOverviewRoute } from '../route';

export const siteMigrationOverviewAssistedRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Let our team migrate your site' ),
			},
		],
	} ),
	getParentRoute: () => siteRoute,
	// Under the migration's own path, so the migration lock lets it through.
	path: 'migration-overview/assisted',
	beforeLoad: async ( { cause, params: { siteSlug } } ) => {
		if ( cause === 'preload' ) {
			return;
		}

		// Only a WordPress migration the customer is still running themselves can be handed to our team.
		const site = await queryClient.ensureQueryData( siteBySlugQuery( siteSlug ) );
		if ( ! isWordPressMigration( site ) || site.site_migration.status_v2 === 'completed' ) {
			throw dashboardRedirect( { to: siteMigrationOverviewRoute.fullPath, params: { siteSlug } } );
		}
	},
} ).lazy( () =>
	import( '.' ).then( ( d ) =>
		createLazyRoute( 'site-migration-overview-assisted' )( {
			component: () => <d.default siteSlug={ siteRoute.useParams().siteSlug } />,
		} )
	)
);
