import { wpcom } from '../wpcom-fetcher';
import type { ClaimedPreviewSite } from './types';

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
 * Moves an anonymous preview site to the signed-in user, unlaunched and private. The browser must have
 * opened the preview's claim link before: that saved the claim secret in an HttpOnly cookie.
 * @param blogId The preview site.
 * @param anonId The visitor's signed-out Tracks ID, so the claim links that visit to the account.
 */
export async function claimPreviewSite(
	blogId: number,
	anonId?: string | null
): Promise< ClaimedPreviewSite > {
	return wpcom.req.post(
		{
			path: `/wow-funnel/preview-sites/${ blogId }/claim-session`,
			apiNamespace: 'wpcom/v2',
		},
		{ ...( anonId && { anon_id: anonId } ) }
	);
}
