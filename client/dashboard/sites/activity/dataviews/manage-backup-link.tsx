import { __ } from '@wordpress/i18n';
import { useAnalytics } from '../../../app/analytics';
import RouterLink from '../../../components/router-link';
import type { Activity } from '../../../components/logs-activity/types';
import type { Site } from '@automattic/api-core';

export function ManageBackupLink( { activity, site }: { activity: Activity; site: Site } ) {
	const { recordTracksEvent } = useAnalytics();

	return (
		<RouterLink
			to={ `/sites/${ site.slug }/backups/${ activity.rewindId }` }
			onClick={ () => {
				recordTracksEvent( 'calypso_dashboard_sites_logs_activity_restore_point_click', {
					activity_id: activity.activityId,
					rewind_id: activity.rewindId,
					site_id: site.ID,
				} );
			} }
		>
			{ __( 'Manage backup' ) }
		</RouterLink>
	);
}
