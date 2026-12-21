import { HostingFeatures } from '@automattic/api-core';
import {
	queryClient,
	siteBySlugQuery,
	siteJetpackModulesQuery,
	siteJetpackSettingsQuery,
} from '@automattic/api-queries';
import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { hasHostingFeature } from '../../../../../../utils/site-features';
import { agencySiteRoute } from '../../route';
import { agencySiteSettingsRoute } from '../route';

export const agencySiteSettingsWebApplicationFirewallRoute = createRoute( {
	staticData: { requiresSiteTypeSupport: 'settingsSecurity' },
	head: () => ( { meta: [ { title: __( 'Web Application Firewall (WAF)' ) } ] } ),
	getParentRoute: () => agencySiteSettingsRoute,
	path: 'web-application-firewall',
	loader: async ( { params: { siteSlug } } ) => {
		const site = await queryClient.ensureQueryData( siteBySlugQuery( siteSlug ) );
		if ( hasHostingFeature( site, HostingFeatures.SECURITY_SETTINGS ) ) {
			await Promise.all( [
				queryClient.ensureQueryData( siteJetpackModulesQuery( site.ID ) ),
				queryClient.ensureQueryData( siteJetpackSettingsQuery( site.ID ) ),
			] );
		}
	},
} ).lazy( () =>
	import( '../../../../../../app-dotcom/routes/sites/site/settings/web-application-firewall' ).then(
		( d ) =>
			createLazyRoute( 'agency-site-settings-web-application-firewall' )( {
				component: () => <d.default siteSlug={ agencySiteRoute.useParams().siteSlug } />,
			} )
	)
);
