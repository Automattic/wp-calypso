import { HostingFeatures } from '@automattic/api-core';
import { siteBySlugQuery } from '@automattic/api-queries';
import { useSuspenseQuery } from '@tanstack/react-query';
import { useRouter } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { useMemo } from 'react';
import Notice from '../../../../../components/notice';
import {
	BackupsPage,
	type BackupsNavigation,
} from '../../../../../sites/backups/components/backups-page';
import { SitesNoticeArbiter } from '../../../../../sites/components/notice-arbiter';
import { hasHostingFeature } from '../../../../../utils/site-features';
import { siteBackupDownloadRoute } from './backup/download/route';
import { siteBackupRestoreRoute } from './backup/restore/route';
import { siteBackupDetailRoute } from './backup/route';
import { siteBackupsIndexRoute } from './route';

function BackupsListPage( { siteSlug, rewindId }: { siteSlug: string; rewindId?: string } ) {
	const router = useRouter();
	const { data: site } = useSuspenseQuery( siteBySlugQuery( siteSlug ) );

	const navigation = useMemo< BackupsNavigation >( () => {
		const listRoute = {
			to: siteBackupsIndexRoute.fullPath,
			params: { siteSlug },
		} as const;
		return {
			listPath: router.buildLocation( listRoute ).pathname,
			selectBackup: ( id ) =>
				id
					? router.navigate( {
							to: siteBackupDetailRoute.fullPath,
							params: { siteSlug, rewindId: id },
							search: ( query: Record< string, string > ) => query,
						} )
					: router.navigate( {
							...listRoute,
							search: ( query: Record< string, string > ) => query,
						} ),
			restoreLinkTo: siteBackupRestoreRoute.fullPath,
			requestRestore: ( id ) =>
				router.navigate( {
					to: siteBackupRestoreRoute.fullPath,
					params: { siteSlug, rewindId: id },
				} ),
			requestDownload: ( id, downloadId ) =>
				downloadId
					? router.navigate( {
							to: siteBackupDownloadRoute.fullPath,
							params: { siteSlug, rewindId: id },
							search: { downloadId },
						} )
					: router.navigate( {
							to: siteBackupDownloadRoute.fullPath,
							params: { siteSlug, rewindId: id },
						} ),
		};
	}, [ router, siteSlug ] );

	return (
		<BackupsPage
			site={ site }
			navigation={ navigation }
			rewindId={ rewindId }
			hasBackups={ hasHostingFeature( site, HostingFeatures.BACKUPS_SELF_SERVE ) }
			extraNotices={
				<SitesNoticeArbiter>
					{ site.__inaccessible_jetpack_error && (
						<Notice variant="warning">
							{ __(
								'Your site’s time zone setting is currently unavailable. Dates and times on this page are displayed in UTC instead.'
							) }
						</Notice>
					) }
				</SitesNoticeArbiter>
			}
		/>
	);
}

export default BackupsListPage;
