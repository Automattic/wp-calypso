import { wowFunnelPendingQuery } from '@automattic/api-queries';
import { useQuery } from '@tanstack/react-query';
import { couldBeUnpaidFunnelSite } from '../utils/wow-funnel';
import type { Site } from '@automattic/api-core';

/**
 * Is this site a preview site its owner has not bought yet?
 *
 * A preview reads as an ordinary Free site, but launching it for free is not the way forward:
 * buying a plan is what keeps it. Asked from the same lookup as useSiteAwaitingCheckout(), with
 * the same gate.
 * @param site The site to check.
 * @returns Whether the answer is still loading, whether the site is a standing preview, the
 *          share link the server gives it once it is built, when the server will delete it, and
 *          where the server sends its owner to buy it.
 */
export function useSiteIsPreview( site: Site ): {
	isLoading: boolean;
	isPreview: boolean;
	shareUrl?: string;
	expiresAt?: Date;
	launchUrl?: string;
} {
	const couldBePreview = couldBeUnpaidFunnelSite( site );

	const { data, isLoading } = useQuery( {
		...wowFunnelPendingQuery(),
		enabled: couldBePreview,
	} );

	const preview = couldBePreview
		? data?.preview_sites?.find( ( { blog_id } ) => blog_id === site.ID )
		: undefined;

	return {
		isLoading: couldBePreview && isLoading,
		isPreview: !! preview,
		shareUrl: preview?.share_url || undefined,
		expiresAt: preview && new Date( preview.expires_at * 1000 ),
		launchUrl: preview?.launch_url || undefined,
	};
}
