import { DotcomFeatures } from '@automattic/api-core';
import {
	domainsQuery,
	siteBySlugQuery,
	sitePreviewLinksQuery,
	siteSettingsQuery,
	queryClient,
} from '@automattic/api-queries';
import { createLazyRoute, createRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { hasPlanFeature } from '../../../../../../utils/site-features';
import { siteRoute } from '../../route';
import { siteSettingsRoute } from '../route';

export const siteSettingsSiteVisibilityRoute = createRoute( {
	staticData: { requiresSiteTypeSupport: 'settingsGeneralDotcomSiteVisibility' },
	head: () => ( {
		meta: [
			{
				title: __( 'Site visibility' ),
			},
		],
	} ),
	getParentRoute: () => siteSettingsRoute,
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
	import( '.' ).then( ( d ) =>
		createLazyRoute( 'site-settings-site-visibility' )( {
			component: () => <d.default siteSlug={ siteRoute.useParams().siteSlug } />,
		} )
	)
);
