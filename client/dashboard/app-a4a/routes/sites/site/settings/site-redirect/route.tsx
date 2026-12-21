import {
	productsQuery,
	queryClient,
	siteBySlugQuery,
	siteRedirectQuery,
} from '@automattic/api-queries';
import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { agencySiteRoute } from '../../route';
import { agencySiteSettingsRoute } from '../route';

export const agencySiteSettingsSiteRedirectRoute = createRoute( {
	staticData: { requiresSiteTypeSupport: 'settingsGeneralRedirect' },
	head: () => ( { meta: [ { title: __( 'Site Redirect' ) } ] } ),
	getParentRoute: () => agencySiteSettingsRoute,
	path: 'site-redirect',
	loader: async ( { params: { siteSlug } } ) => {
		const site = await queryClient.ensureQueryData( siteBySlugQuery( siteSlug ) );
		return await Promise.all( [
			queryClient.ensureQueryData( productsQuery() ),
			queryClient.ensureQueryData( siteRedirectQuery( site.ID ) ),
		] );
	},
} ).lazy( () =>
	import( '../../../../../../app-dotcom/routes/sites/site/settings/site-redirect' ).then( ( d ) =>
		createLazyRoute( 'agency-site-settings-site-redirect' )( {
			component: () => <d.default siteSlug={ agencySiteRoute.useParams().siteSlug } />,
		} )
	)
);
