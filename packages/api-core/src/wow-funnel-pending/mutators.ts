import { wpcom } from '../wpcom-fetcher';
import type { AnonymousPreviewSite, AnonymousPreviewSiteRequest } from './types';

/**
 * Deletes one of the user's unbought preview sites. WordPress.com tears it down in the
 * background, so it goes offline within minutes, and it cannot be restored.
 * @param blogId The preview site. Only its owner may delete it.
 */
export async function discardPreviewSite( blogId: number ): Promise< { discarded: true } > {
	return wpcom.req.post(
		{
			path: '/wow-funnel/pending/discard',
			apiNamespace: 'wpcom/v2',
		},
		{ blog_id: blogId }
	);
}

/**
 * Moves a preview site made without an account to the signed-in user. The browser must have opened the
 * preview's claim link before, which saved the claim secret in an HttpOnly cookie that this request sends.
 * Claiming a preview the user already owns succeeds.
 * @param blogId The preview site.
 */
export async function claimPreviewSite( blogId: number ): Promise< { blog_id: number } > {
	return wpcom.req.post(
		{
			path: `/wow-funnel/preview-sites/${ blogId }/claim-session`,
			apiNamespace: 'wpcom/v2',
		},
		{}
	);
}

/**
 * Makes a preview site for someone who needn't be signed in. The reply sets the preview's claim secret
 * in an HttpOnly cookie. WordPress.com rate-limits it by IP address.
 * @param body What the preview starts from.
 */
export async function createAnonymousPreviewSite(
	body: AnonymousPreviewSiteRequest
): Promise< AnonymousPreviewSite > {
	return wpcom.req.post(
		{
			path: '/wow-funnel/preview-sites/anonymous',
			apiNamespace: 'wpcom/v2',
		},
		body
	);
}
