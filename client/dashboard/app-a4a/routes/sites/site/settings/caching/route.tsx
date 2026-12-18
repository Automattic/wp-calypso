import { HostingFeatures } from '@automattic/api-core';
import { queryClient, siteBySlugQuery, siteEdgeCacheStatusQuery } from '@automattic/api-queries';
import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { hasHostingFeature } from '../../../../../../utils/site-features';
import { agencySiteRoute } from '../../route';
import { agencySiteSettingsRoute } from '../route';

export const agencySiteSettingsCachingRoute = createRoute( {
	staticData: { requiresSiteTypeSupport: 'settingsServer' },
	head: () => ( { meta: [ { title: __( 'Caching' ) } ] } ),
	getParentRoute: () => agencySiteSettingsRoute,
	path: 'caching',
	loader: async ( { params: { siteSlug } } ) => {
		const site = await queryClient.ensureQueryData( siteBySlugQuery( siteSlug ) );
		if ( hasHostingFeature( site, HostingFeatures.CACHING ) ) {
			await queryClient.ensureQueryData( siteEdgeCacheStatusQuery( site.ID ) );
		}
	},
} ).lazy( () =>
	import( '../../../../../../app-dotcom/routes/sites/site/settings/caching' ).then( ( d ) =>
		createLazyRoute( 'agency-site-settings-caching' )( {
			component: () => <d.default siteSlug={ agencySiteRoute.useParams().siteSlug } />,
		} )
	)
);
