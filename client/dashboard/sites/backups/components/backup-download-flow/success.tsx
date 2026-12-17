import { __, sprintf } from '@wordpress/i18n';
import { Stack } from '@wordpress/ui';
import { useAnalytics } from '../../../../app/analytics';
import { Notice, NoticeActionButton } from '../../../../components/notice';
import { Text } from '../../../../components/text';

function SiteBackupDownloadSuccess( {
	downloadPointDate,
	downloadUrl,
	fileSizeBytes,
}: {
	downloadPointDate: string;
	downloadUrl: string;
	fileSizeBytes?: string;
} ) {
	const { recordTracksEvent } = useAnalytics();

	const handleDownloadClick = () => {
		recordTracksEvent( 'calypso_dashboard_backups_download_download_file' );
		window.open( downloadUrl, '_blank' );
	};

	return (
		<Notice
			variant="success"
			title={ __( 'Backup download file is ready' ) }
			actions={
				<NoticeActionButton variant="solid" onClick={ handleDownloadClick }>
					{ __( 'Download file' ) + ( fileSizeBytes ? ` (${ fileSizeBytes })` : '' ) }
				</NoticeActionButton>
			}
		>
			<Stack direction="column" gap="xs">
				<Text>
					{ sprintf(
						/* translators: %s is the date of the download point */
						__( 'We’ve prepared your backup from %s.' ),
						downloadPointDate
					) }
				</Text>
				<Text>
					{ __(
						'For your convenience, we’ve emailed you a link to your downloadable backup file.'
					) }
				</Text>
			</Stack>
		</Notice>
	);
}

export default SiteBackupDownloadSuccess;
