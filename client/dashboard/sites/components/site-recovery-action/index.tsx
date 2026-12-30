import { HostingFeatures } from '@automattic/api-core';
import { __ } from '@wordpress/i18n';
import { useHelpCenter } from '../../../app/help-center';
import { NoticeActionButton, RouterNoticeActionLinkButton } from '../../../components/notice';
import { hasHostingFeature } from '../../../utils/site-features';
import { siteTypeSupportsFeature } from '../../utils/type-feature-support';
import type { Site } from '@automattic/api-core';

/**
 * The main action of a notice about a hosted site that is down: restore a backup if the user can,
 * otherwise contact support.
 */
export function SiteRecoveryAction( { site }: { site: Site } ) {
	const { setShowHelpCenter } = useHelpCenter();
	const canRestoreFromBackup =
		!! site.capabilities?.manage_options &&
		siteTypeSupportsFeature( site, 'backups' ) &&
		hasHostingFeature( site, HostingFeatures.BACKUPS_SELF_SERVE );

	if ( canRestoreFromBackup ) {
		return (
			<RouterNoticeActionLinkButton to={ `/sites/${ site.slug }/backups` } variant="solid">
				{ __( 'Restore from a backup' ) }
			</RouterNoticeActionLinkButton>
		);
	}

	return (
		<NoticeActionButton variant="solid" onClick={ () => setShowHelpCenter( true ) }>
			{ __( 'Contact support' ) }
		</NoticeActionButton>
	);
}
