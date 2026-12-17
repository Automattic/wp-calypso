import { HostingFeatures } from '@automattic/api-core';
import {
	siteCurrentPlanQuery,
	siteBySlugQuery,
	sitePrimaryDataCenterQuery,
	siteSettingsQuery,
	queryClient,
} from '@automattic/api-queries';
import { createLazyRoute, createRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { prefetchApmAccess } from '../../../../../sites/apm/utils/backend-access';
import { hasHostingFeature } from '../../../../../utils/site-features';
import { siteRoute } from '../route';

export const siteSettingsRoute = createRoute( {
	staticData: { requiresSiteTypeSupport: 'settings' },
	head: () => ( {
		meta: [
			{
				title: __( 'Settings' ),
			},
		],
	} ),
	getParentRoute: () => siteRoute,
	path: 'settings',
	loader: async ( { params: { siteSlug } } ) => {
		const site = await queryClient.ensureQueryData( siteBySlugQuery( siteSlug ) );

		queryClient.prefetchQuery( siteCurrentPlanQuery( site.ID ) );

		// SFTP/SSH is the only settings page reachable while the site is broken,
		// and it doesn't need the data fetched below.
		if ( site.__inaccessible_jetpack_error ) {
			return;
		}

		await Promise.all( [
			queryClient.ensureQueryData( siteSettingsQuery( site.ID ) ),
			hasHostingFeature( site, HostingFeatures.PRIMARY_DATA_CENTER ) &&
				queryClient.ensureQueryData( sitePrimaryDataCenterQuery( site.ID ) ),
			prefetchApmAccess(),
		] );
	},
} );

export const siteSettingsIndexRoute = createRoute( {
	getParentRoute: () => siteSettingsRoute,
	path: '/',
} ).lazy( () =>
	import( '.' ).then( ( d ) =>
		createLazyRoute( 'site-settings-index' )( {
			component: () => <d.default siteSlug={ siteRoute.useParams().siteSlug } />,
		} )
	)
);
