import { HostingFeatures } from '@automattic/api-core';
import {
	siteBySlugQuery,
	siteSftpUsersQuery,
	siteSshAccessStatusQuery,
	queryClient,
} from '@automattic/api-queries';
import { createLazyRoute, createRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { hasHostingFeature } from '../../../../../../utils/site-features';
import { siteRoute } from '../../route';
import { siteSettingsRoute } from '../route';

export const siteSettingsSftpSshRoute = createRoute( {
	staticData: {
		requiresSiteTypeSupport: 'settingsServer',
		availableToInaccessibleJetpackSites: true,
	},
	head: () => ( {
		meta: [
			{
				title: __( 'SFTP/SSH' ),
			},
		],
	} ),
	getParentRoute: () => siteSettingsRoute,
	path: 'sftp-ssh',
	loader: async ( { params: { siteSlug } } ) => {
		const site = await queryClient.ensureQueryData( siteBySlugQuery( siteSlug ) );
		if ( hasHostingFeature( site, HostingFeatures.SFTP ) ) {
			queryClient.prefetchQuery( siteSftpUsersQuery( site.ID ) );
		}
		if ( hasHostingFeature( site, HostingFeatures.SSH ) ) {
			queryClient.prefetchQuery( siteSshAccessStatusQuery( site.ID ) );
		}
	},
} ).lazy( () =>
	import( '.' ).then( ( d ) =>
		createLazyRoute( 'site-settings-sftp-ssh' )( {
			component: () => <d.default siteSlug={ siteRoute.useParams().siteSlug } />,
		} )
	)
);
