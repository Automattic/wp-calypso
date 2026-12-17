import { wpcom } from '../wpcom-fetcher';
import type { ClaimablePreviewSite, WowFunnelPending } from './types';

export async function fetchWowFunnelPending(): Promise< WowFunnelPending > {
	return wpcom.req.get( {
		path: '/wow-funnel/pending',
		apiNamespace: 'wpcom/v2',
	} );
}

/**
 * Reads a preview site made without an account, for the browser that can claim it (see
 * `claimPreviewSite()`) or the account that has. A POST, because WordPress.com answers only its own
 * pages and tells them by the request's origin.
 * @param blogId The preview site.
 */
export async function fetchClaimablePreviewSite( blogId: number ): Promise< ClaimablePreviewSite > {
	return wpcom.req.post(
		{
			path: `/wow-funnel/preview-sites/anonymous/${ blogId }/details`,
			apiNamespace: 'wpcom/v2',
		},
		{}
	);
}
