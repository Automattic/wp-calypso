import { createLazyRoute, createRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { siteBackupsRoute } from '../route';

export const siteBackupRoute = createRoute( {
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

export const siteBackupIndexRoute = createRoute( {
	getParentRoute: () => siteBackupRoute,
	path: '/',
} ).lazy( () =>
	import( '..' ).then( ( d ) =>
		createLazyRoute( 'site-backup-index' )( {
			component: () => {
				const { siteSlug, rewindId } = siteBackupRoute.useParams();
				return <d.default siteSlug={ siteSlug } rewindId={ rewindId } />;
			},
		} )
	)
);
