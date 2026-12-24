import { HostingFeatures } from '@automattic/api-core';
import {
	queryClient,
	siteBySlugQuery,
	siteDefensiveModeSettingsQuery,
} from '@automattic/api-queries';
import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { hasHostingFeature } from '../../../../../../utils/site-features';
import { agencySiteRoute } from '../../route';
import { agencySiteSettingsRoute } from '../route';

export const agencySiteSettingsDefensiveModeRoute = createRoute( {
	staticData: { requiresSiteTypeSupport: 'settingsSecurity' },
	head: () => ( { meta: [ { title: __( 'Defensive mode' ) } ] } ),
	getParentRoute: () => agencySiteSettingsRoute,
	path: 'defensive-mode',
	loader: async ( { params: { siteSlug } } ) => {
		const site = await queryClient.ensureQueryData( siteBySlugQuery( siteSlug ) );
		if ( hasHostingFeature( site, HostingFeatures.DEFENSIVE_MODE ) ) {
			await queryClient.ensureQueryData( siteDefensiveModeSettingsQuery( site.ID ) );
		}
	},
} ).lazy( () =>
	import( '../../../../../../app-dotcom/routes/sites/site/settings/defensive-mode' ).then( ( d ) =>
		createLazyRoute( 'agency-site-settings-defensive-mode' )( {
			component: () => <d.default siteSlug={ agencySiteRoute.useParams().siteSlug } />,
		} )
	)
);
