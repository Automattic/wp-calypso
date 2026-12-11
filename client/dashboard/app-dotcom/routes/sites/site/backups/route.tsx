import { HostingFeatures } from '@automattic/api-core';
import {
	siteBackupActivityLogEntriesQuery,
	siteBackupActivityLogGroupCountsQuery,
	siteBackupsQuery,
	siteBySlugQuery,
	siteSettingsQuery,
	queryClient,
} from '@automattic/api-queries';
import { createLazyRoute, createRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { validateDateRangeSearch } from '../../../../../utils/date-range-search';
import { hasHostingFeature } from '../../../../../utils/site-features';
import { siteRoute } from '../route';

export const siteBackupsRoute = createRoute( {
	staticData: { requiresSiteTypeSupport: 'backups' },
	head: () => ( {
		meta: [
			{
				title: __( 'Backups' ),
			},
		],
	} ),
	getParentRoute: () => siteRoute,
	path: 'backups',
	validateSearch: validateDateRangeSearch,
	loader: async ( { params: { siteSlug } } ) => {
		const site = await queryClient.ensureQueryData( siteBySlugQuery( siteSlug ) );
		// Preload activity log backup-related entries and group counts.
		if ( hasHostingFeature( site, HostingFeatures.BACKUPS_SELF_SERVE ) ) {
			queryClient.prefetchQuery( siteBackupActivityLogEntriesQuery( site.ID ) );
			queryClient.prefetchQuery( siteBackupActivityLogGroupCountsQuery( site.ID ) );
		}

		await Promise.all( [
			queryClient.ensureQueryData( siteSettingsQuery( site.ID ) ),
			hasHostingFeature( site, HostingFeatures.BACKUPS_SELF_SERVE ) &&
				queryClient.ensureQueryData( siteBackupsQuery( site.ID ) ),
		] );
	},
} ).lazy( () =>
	import( './layout' ).then( ( d ) =>
		createLazyRoute( 'site-backups' )( {
			component: () => <d.default siteSlug={ siteRoute.useParams().siteSlug } />,
		} )
	)
);

export const siteBackupsIndexRoute = createRoute( {
	getParentRoute: () => siteBackupsRoute,
	path: '/',
} ).lazy( () =>
	import( '.' ).then( ( d ) =>
		createLazyRoute( 'site-backups-index' )( {
			component: () => <d.default siteSlug={ siteRoute.useParams().siteSlug } />,
		} )
	)
);
