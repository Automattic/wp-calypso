import {
	productsQuery,
	siteBySlugQuery,
	siteRedirectQuery,
	queryClient,
} from '@automattic/api-queries';
import { createLazyRoute, createRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { siteRoute } from '../../route';
import { siteSettingsRoute } from '../route';

export const siteSettingsSiteRedirectRoute = createRoute( {
	staticData: { requiresSiteTypeSupport: 'settingsGeneralRedirect' },
	head: () => ( {
		meta: [
			{
				title: __( 'Site Redirect' ),
			},
		],
	} ),
	getParentRoute: () => siteSettingsRoute,
	path: 'site-redirect',
	loader: async ( { params: { siteSlug } } ) => {
		const site = await queryClient.ensureQueryData( siteBySlugQuery( siteSlug ) );
		return await Promise.all( [
			queryClient.ensureQueryData( productsQuery() ),
			queryClient.ensureQueryData( siteRedirectQuery( site.ID ) ),
		] );
	},
} ).lazy( () =>
	import( '.' ).then( ( d ) =>
		createLazyRoute( 'site-settings-site-redirect' )( {
			component: () => <d.default siteSlug={ siteRoute.useParams().siteSlug } />,
		} )
	)
);
