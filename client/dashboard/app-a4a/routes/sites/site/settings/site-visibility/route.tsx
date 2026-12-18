import { DotcomFeatures } from '@automattic/api-core';
import {
	domainsQuery,
	queryClient,
	siteBySlugQuery,
	sitePreviewLinksQuery,
	siteSettingsQuery,
} from '@automattic/api-queries';
import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { hasPlanFeature } from '../../../../../../utils/site-features';
import { agencySiteRoute } from '../../route';
import { agencySiteSettingsRoute } from '../route';

export const agencySiteSettingsSiteVisibilityRoute = createRoute( {
	staticData: { requiresSiteTypeSupport: 'settingsGeneralDotcomSiteVisibility' },
	head: () => ( { meta: [ { title: __( 'Site visibility' ) } ] } ),
	getParentRoute: () => agencySiteSettingsRoute,
	path: 'site-visibility',
	loader: async ( { params: { siteSlug } } ) => {
		const site = await queryClient.ensureQueryData( siteBySlugQuery( siteSlug ) );

		await Promise.all( [
			queryClient.ensureQueryData( siteSettingsQuery( site.ID ) ),
			queryClient.ensureQueryData( domainsQuery() ),
			site.is_coming_soon &&
				hasPlanFeature( site, DotcomFeatures.SITE_PREVIEW_LINKS ) &&
				queryClient.ensureQueryData( sitePreviewLinksQuery( site.ID ) ),
		] );
	},
} ).lazy( () =>
	import( '../../../../../../app-dotcom/routes/sites/site/settings/site-visibility' ).then( ( d ) =>
		createLazyRoute( 'agency-site-settings-site-visibility' )( {
			component: () => <d.default siteSlug={ agencySiteRoute.useParams().siteSlug } />,
		} )
	)
);
