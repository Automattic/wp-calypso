import { HostingFeatures } from '@automattic/api-core';
import {
	queryClient,
	siteBySlugQuery,
	siteCurrentPlanQuery,
	sitePrimaryDataCenterQuery,
	siteSettingsQuery,
} from '@automattic/api-queries';
import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { redirectAsNotAllowed } from '../../../../../app/router/redirect';
import { prefetchApmAccess } from '../../../../../sites/apm/utils/backend-access';
import { hasHostingFeature } from '../../../../../utils/site-features';
import { agencySiteRoute } from '../route';

// `/sites/$siteSlug/settings` – settings hub, mirroring the dotcom dashboard's settings tree
export const agencySiteSettingsRoute = createRoute( {
	staticData: { requiresSiteTypeSupport: 'settings' },
	head: () => ( { meta: [ { title: __( 'Settings' ) } ] } ),
	getParentRoute: () => agencySiteRoute,
	path: 'settings',
	beforeLoad: async ( { cause, params: { siteSlug } } ) => {
		if ( cause === 'preload' ) {
			return;
		}

		// Keep the router in sync with the sidebar, which only offers Settings
		// to users with manage_options on the site.
		const site = await queryClient.ensureQueryData( siteBySlugQuery( siteSlug ) );
		if ( ! site.capabilities?.manage_options ) {
			throw redirectAsNotAllowed( { to: `/sites/${ siteSlug }` } );
		}
	},
	loader: async ( { params: { siteSlug } } ) => {
		const site = await queryClient.ensureQueryData( siteBySlugQuery( siteSlug ) );

		queryClient.prefetchQuery( siteCurrentPlanQuery( site.ID ) );
		await Promise.all( [
			queryClient.ensureQueryData( siteSettingsQuery( site.ID ) ),
			hasHostingFeature( site, HostingFeatures.PRIMARY_DATA_CENTER ) &&
				queryClient.ensureQueryData( sitePrimaryDataCenterQuery( site.ID ) ),
			prefetchApmAccess(),
		] );
	},
} );

export const agencySiteSettingsIndexRoute = createRoute( {
	getParentRoute: () => agencySiteSettingsRoute,
	path: '/',
} ).lazy( () =>
	import( '../../../../../app-dotcom/routes/sites/site/settings' ).then( ( d ) =>
		createLazyRoute( 'agency-site-settings-index' )( {
			component: () => <d.default siteSlug={ agencySiteRoute.useParams().siteSlug } />,
		} )
	)
);
