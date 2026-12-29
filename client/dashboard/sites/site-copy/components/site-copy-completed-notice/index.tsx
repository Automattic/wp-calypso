import {
	siteCopyInitializationQuery,
	userPreferenceMutation,
	userPreferenceQuery,
} from '@automattic/api-queries';
import { useMutation, useQuery, useSuspenseQuery } from '@tanstack/react-query';
import { __ } from '@wordpress/i18n';
import { Stack, Text } from '@wordpress/ui';
import { useState } from 'react';
import { useAnalytics } from '../../../../app/analytics';
import Notice, { NoticeActionLinkButton } from '../../../../components/notice';
import {
	mayShowSiteCopyCompletedNotice,
	siteCopyCompletedNoticeDismissedPreference,
} from '../../utils';
import type { Site } from '@automattic/api-core';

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
	const { data: copy } = useQuery( siteCopyInitializationQuery( site.ID ) );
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
			<Stack direction="column" gap="sm">
				<Text render={ <p /> }>
					{ __(
						'Your new site has the same content as the original. Changes you make here won’t affect the original site.'
					) }
				</Text>
				{ copy?.data_center_fallback && (
					<Text render={ <p /> }>
						{ __(
							'The data center you chose became full before your copy started, so your site runs in a different one.'
						) }
					</Text>
				) }
			</Stack>
		</Notice>
	);
}
