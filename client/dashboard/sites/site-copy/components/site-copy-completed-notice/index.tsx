import {
	siteLatestAtomicTransferQuery,
	userPreferenceMutation,
	userPreferenceQuery,
} from '@automattic/api-queries';
import { useMutation, useQuery, useSuspenseQuery } from '@tanstack/react-query';
import { __ } from '@wordpress/i18n';
import { useState } from 'react';
import { useAnalytics } from '../../../../app/analytics';
import Notice, { NoticeActionLinkButton } from '../../../../components/notice';
import { parseDateAsUTC } from '../../../../utils/datetime';
import { mayBeCopiedSite } from '../../utils';
import type { Site } from '@automattic/api-core';

export interface SiteCopyCompletedSearch {
	/** Set by the Copy Site flow when it hands over to the Overview. */
	copy?: 'completed';
}

const WEEK_IN_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * The Atomic transfer that copied the site, while the copy is recent enough to announce.
 */
function useRecentCopyTransfer( site: Site ) {
	const isCopiedSite = mayBeCopiedSite( site );
	const { data: transfer } = useQuery( {
		...siteLatestAtomicTransferQuery( site.ID ),
		enabled: isCopiedSite,
	} );

	if ( ! isCopiedSite || transfer?.status !== 'completed' ) {
		return undefined;
	}

	// Sites copied before the Overview had this notice shouldn't get it now.
	if ( Date.now() - parseDateAsUTC( transfer.created_at ).getTime() > WEEK_IN_MS ) {
		return undefined;
	}

	return transfer;
}

/**
 * Whether we should show the copy completed notice for a site.
 */
export function useShouldShowSiteCopyCompletedNotice( site: Site ) {
	const { data: dismissedTransferId } = useSuspenseQuery(
		userPreferenceQuery( `site-copy-completed-notice-dismissed-${ site.ID }` )
	);
	const transfer = useRecentCopyTransfer( site );

	return !! transfer && dismissedTransferId !== transfer.atomic_transfer_id;
}

export function SiteCopyCompletedNotice( { site }: { site: Site } ) {
	const { recordTracksEvent } = useAnalytics();
	const { mutate: updateDismissed } = useMutation(
		userPreferenceMutation( `site-copy-completed-notice-dismissed-${ site.ID }` )
	);
	const transfer = useRecentCopyTransfer( site );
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
				updateDismissed( transfer?.atomic_transfer_id );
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
