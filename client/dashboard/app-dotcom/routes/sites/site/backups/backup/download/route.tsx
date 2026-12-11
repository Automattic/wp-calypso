import { createLazyRoute, createRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { siteBackupDetailRoute } from '../route';

export const siteBackupDownloadRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Download backup' ),
			},
		],
	} ),
	getParentRoute: () => siteBackupDetailRoute,
	path: 'download',
	validateSearch: ( search ) => {
		const downloadId = Number( search.downloadId );
		return {
			downloadId: downloadId > 0 ? downloadId : undefined,
		};
	},
} ).lazy( () =>
	import( '.' ).then( ( d ) =>
		createLazyRoute( 'site-backup-download' )( {
			component: () => {
				const { siteSlug, rewindId } = siteBackupDownloadRoute.useParams();
				return (
					<d.default
						siteSlug={ siteSlug }
						rewindId={ rewindId }
						search={ siteBackupDownloadRoute.useSearch() }
					/>
				);
			},
		} )
	)
);
