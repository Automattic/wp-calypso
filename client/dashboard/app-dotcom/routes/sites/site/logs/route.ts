import { LogType } from '@automattic/api-core';
import { siteBySlugQuery, siteSettingsQuery, queryClient } from '@automattic/api-queries';
import { createRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { dashboardRedirect } from '../../../../../app/router/redirect';
import { validateDateRangeSearch } from '../../../../../utils/date-range-search';
import { siteRoute } from '../route';

export const siteLogsRoute = createRoute( {
	staticData: { requiresSiteTypeSupport: 'logs', availableToInaccessibleJetpackSites: true },
	head: () => ( {
		meta: [
			{
				title: __( 'Logs' ),
			},
		],
	} ),
	getParentRoute: () => siteRoute,
	path: 'logs',
	validateSearch: validateDateRangeSearch,
} );

export const siteLogsIndexRoute = createRoute( {
	getParentRoute: () => siteLogsRoute,
	path: '/',
	beforeLoad: ( { params } ) => {
		throw dashboardRedirect( { to: `/sites/${ params.siteSlug }/logs/${ LogType.ACTIVITY }` } );
	},
} );

export async function loadSiteLogsRoute( {
	params: { siteSlug },
}: {
	params: { siteSlug: string };
} ) {
	const site = await queryClient.ensureQueryData( siteBySlugQuery( siteSlug ) );
	// Skip the settings prefetch for sites we know can't reach Jetpack —
	// the request would fail and the Logs page falls back to UTC defaults.
	if ( ! site.__inaccessible_jetpack_error ) {
		await queryClient.prefetchQuery( siteSettingsQuery( site.ID ) );
	}
}
