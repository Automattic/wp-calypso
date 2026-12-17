import { queryClient, siteAgencyBlogQuery, siteBySlugQuery } from '@automattic/api-queries';
import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { redirectAsNotAllowed } from '../../../../../../app/router/redirect';
import { agencySiteRoute } from '../../route';
import { agencySiteSettingsRoute } from '../route';

export const agencySiteSettingsAgencyRoute = createRoute( {
	staticData: { requiresSiteTypeSupport: 'settingsGeneral' },
	head: () => ( { meta: [ { title: __( 'Agency settings' ) } ] } ),
	getParentRoute: () => agencySiteSettingsRoute,
	path: 'agency',
	beforeLoad: async ( { cause, params: { siteSlug } } ) => {
		if ( cause === 'preload' ) {
			return;
		}

		const site = await queryClient.ensureQueryData( siteBySlugQuery( siteSlug ) );
		if ( site.is_wpcom_atomic ) {
			const agencyBlog = await queryClient.ensureQueryData( siteAgencyBlogQuery( site.ID ) );
			if ( ! agencyBlog ) {
				throw redirectAsNotAllowed( {
					to: agencySiteSettingsRoute.fullPath,
					params: { siteSlug },
				} );
			}
		}
	},
	loader: async ( { params: { siteSlug } } ) => {
		const site = await queryClient.ensureQueryData( siteBySlugQuery( siteSlug ) );
		if ( site.is_wpcom_atomic ) {
			await queryClient.ensureQueryData( siteAgencyBlogQuery( site.ID ) );
		}
	},
} ).lazy( () =>
	import( '../../../../../../app-dotcom/routes/sites/site/settings/agency' ).then( ( d ) =>
		createLazyRoute( 'agency-site-settings-agency' )( {
			component: () => <d.default siteSlug={ agencySiteRoute.useParams().siteSlug } />,
		} )
	)
);
