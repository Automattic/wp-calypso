import { wpcom } from '../wpcom-fetcher';
import type { ClaimedPreviewSite, OpenedPreviewSite } from './types';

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
 * Opens an anonymous preview site from its claim link, signed in or not. WordPress.com saves the
 * secret in a cookie that scripts can't read, for `claimPreviewSite` to use later.
 * @param blogId The preview site.
 * @param claimSecret The claim link's secret. Without it, this browser must already have the cookie.
 */
export async function openPreviewSite(
	blogId: number,
	claimSecret?: string | null
): Promise< OpenedPreviewSite > {
	return wpcom.req.post(
		{
			path: `/wow-funnel/preview-sites/${ blogId }/open`,
			apiNamespace: 'wpcom/v2',
		},
		{ ...( claimSecret && { claim_secret: claimSecret } ) }
	);
}

/**
 * Moves an anonymous preview site to the signed-in user, unlaunched and private. The secret comes
 * from the cookie that `openPreviewSite` saved.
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
