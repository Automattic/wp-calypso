import { HostingFeatures } from '@automattic/api-core';
import {
	queryClient,
	siteBySlugQuery,
	siteSftpUsersQuery,
	siteSshAccessStatusQuery,
} from '@automattic/api-queries';
import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { hasHostingFeature } from '../../../../../../utils/site-features';
import { agencySiteRoute } from '../../route';
import { agencySiteSettingsRoute } from '../route';

export const agencySiteSettingsSftpSshRoute = createRoute( {
	staticData: { requiresSiteTypeSupport: 'settingsServer' },
	head: () => ( { meta: [ { title: __( 'SFTP/SSH' ) } ] } ),
	getParentRoute: () => agencySiteSettingsRoute,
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
	import( '../../../../../../app-dotcom/routes/sites/site/settings/sftp-ssh' ).then( ( d ) =>
		createLazyRoute( 'agency-site-settings-sftp-ssh' )( {
			component: () => <d.default siteSlug={ agencySiteRoute.useParams().siteSlug } />,
		} )
	)
);
