import { HostingFeatures } from '@automattic/api-core';
import { JETPACK_SUPPORT_CONNECTION_ISSUES } from '@automattic/urls';
import { __ } from '@wordpress/i18n';
import { useEffect } from 'react';
import { logToLogstash } from 'calypso/lib/logstash';
import { useHelpCenter } from '../../../app/help-center';
import {
	Notice,
	NoticeActionButton,
	NoticeActionLink,
	RouterNoticeActionLink,
	RouterNoticeActionLinkButton,
} from '../../../components/notice';
import { hasHostingFeature } from '../../../utils/site-features';
import { isInJetpackCriticalErrorState } from '../../jetpack-critical-error/utils';
import { siteTypeSupportsFeature } from '../../utils/type-feature-support';
import type { Site } from '@automattic/api-core';

export function InaccessibleJetpackNotice( { error, site }: { error: Error; site?: Site } ) {
	const { setShowHelpCenter } = useHelpCenter();

	useEffect( () => {
		logToLogstash( {
			feature: 'calypso_client',
			message: error.message,
			tags: [ 'dashboard', 'jetpack-inaccessible' ],
			properties: {
				path: window.location.href,
			},
		} );
	}, [ error.message ] );

	// Deliberately ignores the plan: the SFTP/SSH settings page upsells sites that lack the feature.
	const hasCriticalError = !! site && isInJetpackCriticalErrorState( site );
	// The critical-error page already offers SFTP/SSH, so the notice drops it there.
	const canViewSftpSshSettingsRoute =
		! hasCriticalError &&
		!! site?.capabilities?.manage_options &&
		siteTypeSupportsFeature( site, 'settingsServer' );
	const isHostedWithoutCriticalError = ! hasCriticalError && !! site?.is_wpcom_atomic;
	const canRestoreFromBackup =
		isHostedWithoutCriticalError &&
		!! site.capabilities?.manage_options &&
		siteTypeSupportsFeature( site, 'backups' ) &&
		hasHostingFeature( site, HostingFeatures.BACKUPS_SELF_SERVE );

	return (
		<Notice
			variant="error"
			title={ __( 'Your site isn’t responding' ) }
			actions={
				<>
					{ site && hasCriticalError && (
						<RouterNoticeActionLinkButton
							to={ `/sites/${ site.slug }/critical-error` }
							variant="solid"
						>
							{ __( 'See what happened' ) }
						</RouterNoticeActionLinkButton>
					) }
					{ canRestoreFromBackup && (
						<RouterNoticeActionLinkButton to={ `/sites/${ site.slug }/backups` } variant="solid">
							{ __( 'Restore from a backup' ) }
						</RouterNoticeActionLinkButton>
					) }
					{ isHostedWithoutCriticalError && ! canRestoreFromBackup && (
						<NoticeActionButton variant="solid" onClick={ () => setShowHelpCenter( true ) }>
							{ __( 'Contact support' ) }
						</NoticeActionButton>
					) }
					<NoticeActionLink
						href={ JETPACK_SUPPORT_CONNECTION_ISSUES }
						openInNewTab
						rel="noopener noreferrer"
					>
						{ __( 'Troubleshoot your Jetpack connection' ) }
					</NoticeActionLink>
					{ site && canViewSftpSshSettingsRoute && (
						<RouterNoticeActionLink to={ `/sites/${ site.slug }/settings/sftp-ssh` }>
							{ __( 'Connect over SFTP/SSH' ) }
						</RouterNoticeActionLink>
					) }
				</>
			}
		>
			{ __( 'WordPress.com can’t reach your site right now.' ) }
		</Notice>
	);
}
