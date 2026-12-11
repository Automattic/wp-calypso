import { createLazyRoute, createRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { siteBackupsRoute } from '../route';

export const siteBackupDetailRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Backups' ),
			},
		],
	} ),
	getParentRoute: () => siteBackupsRoute,
	path: '$rewindId',
} );

export const siteBackupDetailIndexRoute = createRoute( {
	getParentRoute: () => siteBackupDetailRoute,
	path: '/',
} ).lazy( () =>
	import( '..' ).then( ( d ) =>
		createLazyRoute( 'site-backup-detail' )( {
			component: () => {
				const { siteSlug, rewindId } = siteBackupDetailRoute.useParams();
				return <d.default siteSlug={ siteSlug } rewindId={ rewindId } />;
			},
		} )
	)
);
