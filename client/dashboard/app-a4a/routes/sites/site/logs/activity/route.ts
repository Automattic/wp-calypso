import { queryClient, siteBySlugQuery, siteSettingsQuery } from '@automattic/api-queries';
import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { validateDateRangeSearch } from '../../../../../../utils/date-range-search';
import { agencySiteLogsRoute } from '../route';

// `/sites/$siteSlug/logs/activity` – activity log detailed view
export const agencySiteLogsActivityRoute = createRoute( {
	head: () => ( { meta: [ { title: __( 'Activity' ) } ] } ),
	getParentRoute: () => agencySiteLogsRoute,
	path: 'activity',
	validateSearch: validateDateRangeSearch,
	loader: async ( { params: { siteSlug } } ) => {
		const site = await queryClient.ensureQueryData( siteBySlugQuery( siteSlug ) );
		if ( ! site.__inaccessible_jetpack_error ) {
			await queryClient.prefetchQuery( siteSettingsQuery( site.ID ) );
		}
	},
} ).lazy( () =>
	import( '.' ).then( ( d ) =>
		createLazyRoute( 'agency-site-logs-activity' )( {
			component: d.default,
		} )
	)
);
