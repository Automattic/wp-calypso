import { siteJetpackMonitorStatusQuery } from '@automattic/api-queries';
import { useQuery } from '@tanstack/react-query';
import { __, sprintf } from '@wordpress/i18n';
import { useFormattedTime } from '../../../../components/formatted-time';
import { Notice, RouterNoticeActionLink } from '../../../../components/notice';
import { parseDateAsUTC } from '../../../../utils/datetime';
import { SiteRecoveryAction } from '../../../components/site-recovery-action';
import { canHaveSiteDownNotice } from '../../utils';
import type { Site } from '@automattic/api-core';

/**
 * Returns when Jetpack Monitor reported the site down, or `null` when there is nothing to show.
 */
export function useSiteDownSince( site: Site ): Date | null {
	const isEligible = canHaveSiteDownNotice( site );
	const { data, isError } = useQuery( {
		...siteJetpackMonitorStatusQuery( site.ID ),
		enabled: isEligible,
		retry: false,
		// The route loader has already asked. Asking again on mount could make the notice pop in late.
		// `retryOnMount` covers a failed load without data, `refetchOnMount` one with stale data.
		retryOnMount: false,
		refetchOnMount: false,
	} );

	// A failed refetch keeps the last answer in `data`, which may no longer be true.
	if ( ! isEligible || isError || data?.status !== false ) {
		return null;
	}

	// A site that was never checked also reads as down, but has no valid date.
	const downSince = parseDateAsUTC( data.last_status_change ?? '' );
	return isNaN( downSince.getTime() ) ? null : downSince;
}

export function SiteDownNotice( { site, downSince }: { site: Site; downSince: Date } ) {
	const formattedDownSince = useFormattedTime( downSince.toISOString(), {
		dateStyle: 'medium',
		timeStyle: 'short',
	} );

	return (
		<Notice
			variant="error"
			title={ __( 'Your site appears to be down for visitors' ) }
			actions={
				<>
					<SiteRecoveryAction site={ site } />
					<RouterNoticeActionLink to={ `/sites/${ site.slug }/settings/sftp-ssh` }>
						{ __( 'Connect over SFTP/SSH' ) }
					</RouterNoticeActionLink>
				</>
			}
		>
			{ sprintf(
				// translators: %s: date and time, e.g. "Jan 5, 2026, 10:30 AM".
				__( 'Jetpack Monitor reported your site down on %s and hasn’t reported it back up since.' ),
				formattedDownSince
			) }
		</Notice>
	);
}
