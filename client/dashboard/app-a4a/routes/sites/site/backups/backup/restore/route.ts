import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { agencySiteBackupDetailRoute } from '../route';

export const agencySiteBackupRestoreRoute = createRoute( {
	head: () => ( { meta: [ { title: __( 'Site restore' ) } ] } ),
	getParentRoute: () => agencySiteBackupDetailRoute,
	path: 'restore',
} ).lazy( () =>
	import( '.' ).then( ( d ) =>
		createLazyRoute( 'agency-site-backup-restore' )( {
			component: d.default,
		} )
	)
);
