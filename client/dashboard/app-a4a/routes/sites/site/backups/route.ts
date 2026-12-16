import {
	agencySiteQuery,
	queryClient,
	siteBackupsQuery,
	siteBySlugQuery,
	siteSettingsQuery,
} from '@automattic/api-queries';
import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { validateDateRangeSearch } from '../../../../../utils/date-range-search';
import { agencySiteRoute } from '../route';

// `/sites/$siteSlug/backups` – layout that hosts the backups list/detail views
export const agencySiteBackupsRoute = createRoute( {
	head: () => ( { meta: [ { title: __( 'Backups' ) } ] } ),
	getParentRoute: () => agencySiteRoute,
	path: 'backups',
	validateSearch: validateDateRangeSearch,
	loader: async ( { params: { siteSlug } } ) => {
		const [ agencySite, site ] = await Promise.all( [
			queryClient.ensureQueryData( agencySiteQuery( siteSlug ) ),
			queryClient.ensureQueryData( siteBySlugQuery( siteSlug ) ),
		] );

		if ( ! agencySite?.has_backup ) {
			return;
		}

		await Promise.all( [
			queryClient.ensureQueryData( siteSettingsQuery( site.ID ) ),
			queryClient.ensureQueryData( siteBackupsQuery( site.ID ) ),
		] );
	},
} ).lazy( () =>
	import( '../../../../../agency/sites/site/backups' ).then( ( d ) =>
		createLazyRoute( 'agency-site-backups' )( {
			component: d.default,
		} )
	)
);

export const agencySiteBackupsIndexRoute = createRoute( {
	getParentRoute: () => agencySiteBackupsRoute,
	path: '/',
} ).lazy( () =>
	import( '../../../../../agency/sites/site/backups-list-page' ).then( ( d ) =>
		createLazyRoute( 'agency-site-backups-index' )( {
			component: d.default,
		} )
	)
);
