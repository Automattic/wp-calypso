import { siteBySlugQuery } from '@automattic/api-queries';
import { useSuspenseQuery } from '@tanstack/react-query';
import { __ } from '@wordpress/i18n';
import Breadcrumbs from '../../../../../../../app/breadcrumbs';
import { PageHeader } from '../../../../../../../components/page-header';
import PageLayout from '../../../../../../../components/page-layout';
import { BackupRestoreFlow } from '../../../../../../../sites/backups/components/backup-restore-flow';
import { siteBackupRestoreRoute } from './route';

function SiteBackupRestore( { siteSlug, rewindId }: { siteSlug: string; rewindId: string } ) {
	const { data: site } = useSuspenseQuery( siteBySlugQuery( siteSlug ) );

	return (
		<PageLayout
			size="small"
			header={
				<PageHeader prefix={ <Breadcrumbs length={ 2 } /> } title={ __( 'Site restore' ) } />
			}
		>
			<BackupRestoreFlow
				site={ site }
				rewindId={ rewindId }
				restoreLinkTo={ siteBackupRestoreRoute.fullPath }
			/>
		</PageLayout>
	);
}

export default SiteBackupRestore;
