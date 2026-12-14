import { createLazyRoute, createRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { siteBackupDetailRoute } from '../route';

export const siteBackupRestoreRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Site restore' ),
			},
		],
	} ),
	getParentRoute: () => siteBackupDetailRoute,
	path: 'restore',
} ).lazy( () =>
	import( '.' ).then( ( d ) =>
		createLazyRoute( 'site-backup-restore' )( {
			component: () => {
				const { siteSlug, rewindId } = siteBackupRestoreRoute.useParams();
				return <d.default siteSlug={ siteSlug } rewindId={ rewindId } />;
			},
		} )
	)
);
