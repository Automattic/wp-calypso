import { siteBySlugQuery, queryClient } from '@automattic/api-queries';
import { createLazyRoute, createRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { dashboardRedirect } from '../../../../../app/router/redirect';
import {
	getSiteMigrationState,
	isAssistedWordPressMigration,
	isWordPressMigration,
	shouldShowMigrationOverview,
} from '../../../../../utils/site-status';
import { siteRoute, siteOverviewRoute } from '../route';
import type { Site } from '@automattic/api-core';

export const siteMigrationOverviewRoute = createRoute( {
	head: ( { loaderData }: { loaderData?: { site: Site } } ) => {
		const migrationState = loaderData && getSiteMigrationState( loaderData.site );
		let title;
		if ( loaderData && isWordPressMigration( loaderData.site ) ) {
			// One page walks a WordPress migration through all of its states, so the title can't name just one.
			title = __( 'Your migration' );
		} else if ( migrationState?.status === 'pending' ) {
			title = __( 'Your WordPress site is ready to be migrated' );
		} else if ( migrationState?.type === 'difm' ) {
			title = __( 'We’ve received your migration request' );
		} else {
			title = __( 'Your migration is underway' );
		}

		return {
			meta: [
				{
					title,
				},
			],
		};
	},
	getParentRoute: () => siteRoute,
	path: 'migration-overview',
	staticData: { isFullscreen: true },
	validateSearch: ( search: Record< string, unknown > ) => ( {
		// Set by the flow that just set the site up as a migration, which the site may not read as yet.
		preparing: search.preparing === true || search.preparing === 'true' ? true : undefined,
	} ),
	beforeLoad: async ( { cause, params: { siteSlug }, search } ) => {
		if ( cause === 'preload' ) {
			return;
		}

		let site = await queryClient.ensureQueryData( siteBySlugQuery( siteSlug ) );
		if ( ! shouldShowMigrationOverview( site ) ) {
			// A cached site can predate its migration, as when arriving from the flow that just started one.
			// So read it again before turning anyone away, unless it was read moments ago for this navigation.
			site = await queryClient
				.fetchQuery( { ...siteBySlugQuery( siteSlug ), staleTime: 1000, retry: false } )
				.catch( () => site );
		}

		if (
			! shouldShowMigrationOverview( site ) &&
			! (
				search.preparing &&
				! isWordPressMigration( site ) &&
				! isAssistedWordPressMigration( site )
			)
		) {
			throw dashboardRedirect( { to: siteOverviewRoute.fullPath, params: { siteSlug } } );
		}
	},
	loader: async ( { params: { siteSlug } } ) => ( {
		site: await queryClient.ensureQueryData( siteBySlugQuery( siteSlug ) ),
	} ),
} ).lazy( () =>
	import( '.' ).then( ( d ) =>
		createLazyRoute( 'site-migration-overview' )( {
			component: () => (
				<d.default
					siteSlug={ siteRoute.useParams().siteSlug }
					isPreparing={ !! siteMigrationOverviewRoute.useSearch().preparing }
				/>
			),
		} )
	)
);
