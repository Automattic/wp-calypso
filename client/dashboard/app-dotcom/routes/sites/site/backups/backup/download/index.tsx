import { siteBySlugQuery } from '@automattic/api-queries';
import { useSuspenseQuery } from '@tanstack/react-query';
import { useRouter } from '@tanstack/react-router';
import { useCallback } from 'react';
import { siteBackupDownloadRoute } from '../../../../../../../app/router/sites';
import { BackupDownloadPage } from '../../../../../../../sites/backups/components/backup-download-page';

function SiteBackupDownload( {
	siteSlug,
	rewindId,
	search = {},
}: {
	siteSlug: string;
	rewindId: string;
	search?: { downloadId?: number };
} ) {
	const { downloadId } = search;
	const { data: site } = useSuspenseQuery( siteBySlugQuery( siteSlug ) );
	const router = useRouter();

	const onConsumeDownloadId = useCallback( () => {
		router.navigate( {
			to: siteBackupDownloadRoute.fullPath,
			params: { siteSlug, rewindId },
			search: {},
			replace: true,
		} );
	}, [ router, siteSlug, rewindId ] );

	return (
		<BackupDownloadPage
			site={ site }
			rewindId={ rewindId }
			downloadId={ downloadId }
			onConsumeDownloadId={ onConsumeDownloadId }
		/>
	);
}

export default SiteBackupDownload;
