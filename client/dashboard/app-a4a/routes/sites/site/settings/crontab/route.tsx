import { HostingFeatures } from '@automattic/api-core';
import { queryClient, siteBySlugQuery, siteCrontabsQuery } from '@automattic/api-queries';
import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { hasHostingFeature } from '../../../../../../utils/site-features';
import { agencySiteRoute } from '../../route';
import { agencySiteSettingsRoute } from '../route';

export const agencySiteSettingsCrontabRoute = createRoute( {
	head: () => ( { meta: [ { title: __( 'Cron' ) } ] } ),
	getParentRoute: () => agencySiteSettingsRoute,
	path: 'crontab',
} );

export const agencySiteSettingsCrontabIndexRoute = createRoute( {
	getParentRoute: () => agencySiteSettingsCrontabRoute,
	path: '/',
	loader: async ( { params: { siteSlug } } ) => {
		const site = await queryClient.ensureQueryData( siteBySlugQuery( siteSlug ) );
		if ( hasHostingFeature( site, HostingFeatures.SSH ) ) {
			queryClient.prefetchQuery( siteCrontabsQuery( site.ID ) );
		}
	},
} ).lazy( () =>
	import( '../../../../../../app-dotcom/routes/sites/site/settings/crontab' ).then( ( d ) =>
		createLazyRoute( 'agency-site-settings-crontab-index' )( {
			component: () => <d.default siteSlug={ agencySiteRoute.useParams().siteSlug } />,
		} )
	)
);
