import { wpcom } from '../wpcom-fetcher';
import type { ClaimablePreviewSite, PreviewSiteGuestLink, WowFunnelPending } from './types';

/**
 * Reads the user's unpaid funnel site and preview sites. Signed out, with `blogId`, it answers with
 * that preview alone when this browser holds its claim cookie.
 * @param blogId The preview's blog ID.
 */
export async function fetchWowFunnelPending( blogId?: number ): Promise< WowFunnelPending > {
	return wpcom.req.get(
		{
			path: '/wow-funnel/pending',
			apiNamespace: 'wpcom/v2',
		},
		blogId ? { blog_id: blogId } : {}
	);
}

/**
 * Reads a preview site made without an account, which needs no permission. It answers for any site
 * that isn't private, so check that it's one still to launch.
 * @param blogId The preview site.
 */
export async function fetchClaimablePreviewSite( blogId: number ): Promise< ClaimablePreviewSite > {
	return wpcom.req.get(
		{ path: `/sites/${ blogId }`, apiVersion: '1.1' },
		{ fields: 'ID,name,URL,launch_status' }
	);
}

/**
 * Makes a guest link to a preview site, for the browser that holds its claim cookie (see
 * `claimPreviewSite()`). Fails with `preview_site_not_ready` while the site is being set up.
 * @param blogId The preview site.
 */
export async function createPreviewSiteGuestLink(
	blogId: number
): Promise< PreviewSiteGuestLink > {
	return wpcom.req.post(
		{
			path: `/wow-funnel/preview-sites/anonymous/${ blogId }/guest-link`,
			apiNamespace: 'wpcom/v2',
		},
		{}
	);
}
