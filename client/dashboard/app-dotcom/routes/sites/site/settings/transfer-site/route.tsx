import { siteBySlugQuery, queryClient } from '@automattic/api-queries';
import { createLazyRoute, createRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { AUTH_QUERY_KEY } from '../../../../../../app/auth';
import { redirectAsNotAllowed } from '../../../../../../app/router/redirect';
import { canTransferSite } from '../../../../../../sites/site-actions/utils';
import { siteRoute } from '../../route';
import { siteSettingsRoute } from '../route';
import type { User } from '@automattic/api-core';

export const siteSettingsTransferSiteRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Transfer site' ),
			},
		],
	} ),
	getParentRoute: () => siteSettingsRoute,
	path: 'transfer-site',
	beforeLoad: async ( { cause, params: { siteSlug } } ) => {
		if ( cause === 'preload' ) {
			return;
		}

		const user = queryClient.getQueryData< User >( AUTH_QUERY_KEY );
		const site = await queryClient.ensureQueryData( siteBySlugQuery( siteSlug ) );
		if ( ! user || ! canTransferSite( site, user ) ) {
			throw redirectAsNotAllowed( { to: siteSettingsRoute.fullPath, params: { siteSlug } } );
		}
	},
} ).lazy( () =>
	import( '.' ).then( ( d ) =>
		createLazyRoute( 'site-settings-transfer-site' )( {
			component: () => (
				<d.default siteSlug={ siteRoute.useParams().siteSlug } context="dashboard_v2" />
			),
		} )
	)
);
