import {
	siteCopyInitializationQuery,
	userPreferenceMutation,
	userPreferenceQuery,
} from '@automattic/api-queries';
import { useMutation, useQuery, useSuspenseQuery } from '@tanstack/react-query';
import { __ } from '@wordpress/i18n';
import { useState } from 'react';
import { useAnalytics } from '../../../../app/analytics';
import Notice, { NoticeActionLinkButton } from '../../../../components/notice';
import {
	mayShowSiteCopyCompletedNotice,
	siteCopyCompletedNoticeDismissedPreference,
} from '../../utils';
import type { Site } from '@automattic/api-core';

export interface SiteCopyCompletedSearch {
	/** Set by the Copy Site flow when it hands over to the Overview. */
	copy?: 'completed';
}

/**
 * Whether we should show the copy completed notice for a site.
 */
export function useShouldShowSiteCopyCompletedNotice( site: Site ) {
	const { data: isDismissed } = useSuspenseQuery(
		userPreferenceQuery( siteCopyCompletedNoticeDismissedPreference( site ) )
	);
	const mayShow = mayShowSiteCopyCompletedNotice( site, Boolean( isDismissed ) );
	const { data: copy } = useQuery( {
		...siteCopyInitializationQuery( site.ID ),
		enabled: mayShow,
	} );

	return mayShow && copy?.status === 'completed';
}

export function SiteCopyCompletedNotice( { site }: { site: Site } ) {
	const { recordTracksEvent } = useAnalytics();
	const { mutate: updateDismissed } = useMutation(
		userPreferenceMutation( siteCopyCompletedNoticeDismissedPreference( site ) )
	);
	const [ isDismissed, setIsDismissed ] = useState( false );

	if ( isDismissed ) {
		return null;
	}

	return (
		<Notice
			variant="success"
			title={ __( 'Your copied site is ready!' ) }
			onClose={ () => {
				recordTracksEvent( 'calypso_dashboard_site_copy_completed_notice_dismiss', {
					site_id: site.ID,
				} );
				setIsDismissed( true );
				updateDismissed( true );
			} }
			actions={
				<NoticeActionLinkButton
					variant="outline"
					href={ site.URL }
					openInNewTab
					rel="noopener noreferrer"
					onClick={ () =>
						recordTracksEvent( 'calypso_dashboard_site_copy_completed_notice_view_site_click', {
							site_id: site.ID,
						} )
					}
				>
					{ __( 'View site' ) }
				</NoticeActionLinkButton>
			}
		>
			{ __( 'Now it’s time to choose a name and customize a few settings to make it unique.' ) }
		</Notice>
	);
}
