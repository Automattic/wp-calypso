import { wowFunnelPendingQuery } from '@automattic/api-queries';
import { useQuery } from '@tanstack/react-query';
import { couldBeUnpaidFunnelSite } from '../../utils/site-types';
import { canResumeFromEntryUrl } from '../utils/wow-funnel';
import type { Site, WowFunnelPendingSite } from '@automattic/api-core';

/**
 * Is this the site a funnel built for the user before they paid for it?
 *
 * Such a site reads as being on the Free plan, when it is really waiting for the plan in its
 * owner's cart. Nothing on the site object says so, and a user has at most one, so the answer
 * comes from a single lookup shared by every row — and only asked at all when a row could be that
 * site, which for nearly every user is never.
 *
 * "Could be" means on Atomic and on the Free plan. A funnel that builds its own site starts it as
 * a Simple one and takes it Atomic a few minutes later, so for those minutes the row is not
 * recognized. Asking for every Free site instead would put the request on most users' Sites list.
 *
 * The lookup is safe to make from here. The server drops its pointer as it reads it only when the
 * site is no longer held (paid for, reverted, or its hold has lapsed), which is the same check the
 * funnel itself applies on entry.
 * @param site The site in this row.
 * @returns The held site's funnel run when this row is it and can be resumed, otherwise undefined.
 */
export function useSiteAwaitingCheckout( site: Site ): WowFunnelPendingSite | undefined {
	const couldBeAwaitingCheckout = couldBeUnpaidFunnelSite( site );

	const { data } = useQuery( {
		...wowFunnelPendingQuery(),
		enabled: couldBeAwaitingCheckout,
	} );

	if ( ! couldBeAwaitingCheckout || ! data?.pending || data.blog_id !== site.ID ) {
		return undefined;
	}

	return canResumeFromEntryUrl( data ) ? data : undefined;
}
