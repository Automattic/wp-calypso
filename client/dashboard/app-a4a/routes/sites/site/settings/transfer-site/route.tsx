import { queryClient, siteBySlugQuery } from '@automattic/api-queries';
import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { AUTH_QUERY_KEY } from '../../../../../../app/auth';
import { redirectAsNotAllowed } from '../../../../../../app/router/redirect';
import { canTransferSite } from '../../../../../../sites/site-actions/utils';
import { agencySiteRoute } from '../../route';
import { agencySiteSettingsRoute } from '../route';
import type { User } from '@automattic/api-core';

export const agencySiteSettingsTransferSiteRoute = createRoute( {
	head: () => ( { meta: [ { title: __( 'Transfer site' ) } ] } ),
	getParentRoute: () => agencySiteSettingsRoute,
	path: 'transfer-site',
	beforeLoad: async ( { cause, params: { siteSlug } } ) => {
		if ( cause === 'preload' ) {
			return;
		}

		const user = queryClient.getQueryData< User >( AUTH_QUERY_KEY );
		const site = await queryClient.ensureQueryData( siteBySlugQuery( siteSlug ) );
		if ( ! user || ! canTransferSite( site, user ) ) {
			throw redirectAsNotAllowed( { to: agencySiteSettingsRoute.fullPath, params: { siteSlug } } );
		}
	},
} ).lazy( () =>
	import( '../../../../../../app-dotcom/routes/sites/site/settings/transfer-site' ).then( ( d ) =>
		createLazyRoute( 'agency-site-settings-transfer-site' )( {
			component: () => (
				<d.default siteSlug={ agencySiteRoute.useParams().siteSlug } context="dashboard_v2" />
			),
		} )
	)
);
