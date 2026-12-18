import { HostingFeatures } from '@automattic/api-core';
import { siteBySlugQuery, siteCrontabsQuery, queryClient } from '@automattic/api-queries';
import { createLazyRoute, createRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { hasHostingFeature } from '../../../../../../utils/site-features';
import { siteRoute } from '../../route';
import { siteSettingsRoute } from '../route';

export const siteSettingsCrontabRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Cron' ),
			},
		],
	} ),
	getParentRoute: () => siteSettingsRoute,
	path: 'crontab',
	beforeLoad: ( { cause } ) => {
		if ( cause === 'preload' ) {
			return;
		}
	},
} );

export const siteSettingsCrontabIndexRoute = createRoute( {
	getParentRoute: () => siteSettingsCrontabRoute,
	path: '/',
	loader: async ( { params: { siteSlug } } ) => {
		const site = await queryClient.ensureQueryData( siteBySlugQuery( siteSlug ) );
		if ( hasHostingFeature( site, HostingFeatures.SSH ) ) {
			queryClient.prefetchQuery( siteCrontabsQuery( site.ID ) );
		}
	},
} ).lazy( () =>
	import( '.' ).then( ( d ) =>
		createLazyRoute( 'site-settings-crontab-index' )( {
			component: () => <d.default siteSlug={ siteRoute.useParams().siteSlug } />,
		} )
	)
);
