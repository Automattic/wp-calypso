import {
	agencySiteQuery,
	queryClient,
	siteBySlugQuery,
	siteScanQuery,
	siteSettingsQuery,
} from '@automattic/api-queries';
import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { dashboardRedirect } from '../../../../../app/router/redirect';
import { agencySiteRoute } from '../route';

// `/sites/$siteSlug/scan` – layout that gates on the agency site's has_scan flag
export const agencySiteScanRoute = createRoute( {
	head: () => ( { meta: [ { title: __( 'Scan' ) } ] } ),
	getParentRoute: () => agencySiteRoute,
	path: 'scan',
	loader: async ( { params: { siteSlug } } ) => {
		const agencySite = await queryClient.ensureQueryData( agencySiteQuery( siteSlug ) );
		if ( ! agencySite?.has_scan ) {
			return;
		}
		const site = await queryClient.ensureQueryData( siteBySlugQuery( siteSlug ) );
		await Promise.all( [
			queryClient.ensureQueryData( siteSettingsQuery( site.ID ) ),
			queryClient.ensureQueryData( siteScanQuery( site.ID ) ),
		] );
	},
} ).lazy( () =>
	import( '../../../../../agency/sites/site/scan' ).then( ( d ) =>
		createLazyRoute( 'agency-site-scan' )( {
			component: d.default,
		} )
	)
);

export const agencySiteScanIndexRoute = createRoute( {
	getParentRoute: () => agencySiteScanRoute,
	path: '/',
	beforeLoad: ( { params: { siteSlug } } ) => {
		throw dashboardRedirect( { to: `/sites/${ siteSlug }/scan/active` } );
	},
} );
