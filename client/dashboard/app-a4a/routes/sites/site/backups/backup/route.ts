import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { agencySiteBackupsRoute } from '../route';

// `/sites/$siteSlug/backups/$rewindId` – layout hosting the detail view + restore/download flows
export const agencySiteBackupDetailRoute = createRoute( {
	head: () => ( { meta: [ { title: __( 'Backups' ) } ] } ),
	getParentRoute: () => agencySiteBackupsRoute,
	path: '$rewindId',
} );

export const agencySiteBackupDetailIndexRoute = createRoute( {
	getParentRoute: () => agencySiteBackupDetailRoute,
	path: '/',
} ).lazy( () =>
	import( '../../../../../../agency/sites/site/backups-list-page' ).then( ( d ) =>
		createLazyRoute( 'agency-site-backup-detail' )( {
			component: d.default,
		} )
	)
);
