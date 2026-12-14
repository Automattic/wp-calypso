import { HostingFeatures } from '@automattic/api-core';
import {
	siteBySlugQuery,
	siteScanQuery,
	siteSettingsQuery,
	queryClient,
} from '@automattic/api-queries';
import { createRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { dashboardRedirect } from '../../../../../app/router/redirect';
import { hasHostingFeature } from '../../../../../utils/site-features';
import { siteRoute } from '../route';

export const siteScanRoute = createRoute( {
	staticData: { requiresSiteTypeSupport: 'scan' },
	head: () => ( {
		meta: [
			{
				title: __( 'Scan' ),
			},
		],
	} ),
	getParentRoute: () => siteRoute,
	path: 'scan',
	loader: async ( { params: { siteSlug } } ) => {
		const site = await queryClient.ensureQueryData( siteBySlugQuery( siteSlug ) );
		await Promise.all( [
			queryClient.ensureQueryData( siteSettingsQuery( site.ID ) ),
			hasHostingFeature( site, HostingFeatures.SCAN_SELF_SERVE ) &&
				queryClient.ensureQueryData( siteScanQuery( site.ID ) ),
		] );
	},
} );

export const siteScanIndexRoute = createRoute( {
	getParentRoute: () => siteScanRoute,
	path: '/',
	beforeLoad: ( { params } ) => {
		throw dashboardRedirect( { to: `/sites/${ params.siteSlug }/scan/active` } );
	},
} );
