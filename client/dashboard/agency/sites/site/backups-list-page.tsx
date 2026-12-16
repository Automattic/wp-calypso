import { siteBySlugQuery } from '@automattic/api-queries';
import { useSuspenseQuery } from '@tanstack/react-query';
import { useParams, useRouter } from '@tanstack/react-router';
import { useMemo } from 'react';
import { agencySiteBackupDownloadRoute } from '../../../app-a4a/routes/sites/site/backups/backup/download/route';
import { agencySiteBackupRestoreRoute } from '../../../app-a4a/routes/sites/site/backups/backup/restore/route';
import { agencySiteBackupDetailRoute } from '../../../app-a4a/routes/sites/site/backups/backup/route';
import { agencySiteBackupsIndexRoute } from '../../../app-a4a/routes/sites/site/backups/route';
import { agencySiteRoute } from '../../../app-a4a/routes/sites/site/route';
import {
	BackupsPage,
	type BackupsNavigation,
} from '../../../sites/backups/components/backups-page';

export default function AgencySiteBackupsListPage() {
	const { siteSlug } = agencySiteRoute.useParams();
	const router = useRouter();
	const { data: site } = useSuspenseQuery( siteBySlugQuery( siteSlug ) );

	const routeParams = useParams( { strict: false, shouldThrow: false } ) as
		{ rewindId?: string } | undefined;
	const rewindId = routeParams?.rewindId;

	const navigation = useMemo< BackupsNavigation >( () => {
		const listRoute = {
			to: agencySiteBackupsIndexRoute.fullPath,
			params: { siteSlug },
		} as const;
		return {
			listPath: router.buildLocation( listRoute ).pathname,
			selectBackup: ( id ) =>
				id
					? router.navigate( {
							to: agencySiteBackupDetailRoute.fullPath,
							params: { siteSlug, rewindId: id },
							search: ( query: Record< string, string > ) => query,
						} )
					: router.navigate( {
							...listRoute,
							search: ( query: Record< string, string > ) => query,
						} ),
			restoreLinkTo: agencySiteBackupRestoreRoute.fullPath,
			requestRestore: ( id ) =>
				router.navigate( {
					to: agencySiteBackupRestoreRoute.fullPath,
					params: { siteSlug, rewindId: id },
				} ),
			requestDownload: ( id, downloadId ) =>
				downloadId
					? router.navigate( {
							to: agencySiteBackupDownloadRoute.fullPath,
							params: { siteSlug, rewindId: id },
							search: { downloadId },
						} )
					: router.navigate( {
							to: agencySiteBackupDownloadRoute.fullPath,
							params: { siteSlug, rewindId: id },
						} ),
		};
	}, [ router, siteSlug ] );

	return <BackupsPage site={ site } navigation={ navigation } rewindId={ rewindId } />;
}
