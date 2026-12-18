import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { agencySiteBackupsRoute } from '../route';

// `/sites/$siteSlug/backups/$rewindId` – layout hosting the detail view + restore/download flows
export const agencySiteBackupRoute = createRoute( {
	head: () => ( { meta: [ { title: __( 'Backups' ) } ] } ),
	getParentRoute: () => agencySiteBackupsRoute,
	path: '$rewindId',
} );

export const agencySiteBackupIndexRoute = createRoute( {
	getParentRoute: () => agencySiteBackupRoute,
	path: '/',
} ).lazy( () =>
	import( '..' ).then( ( d ) =>
		createLazyRoute( 'agency-site-backup-index' )( {
			component: d.default,
		} )
	)
);
