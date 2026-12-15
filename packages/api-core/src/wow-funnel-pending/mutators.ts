import { wpcom } from '../wpcom-fetcher';
import type { OpenedPreviewSite, PreviewSiteClaim } from './types';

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
 * Opens a preview site from its claim link, signed in or not. WordPress.com saves the claim secret in a
 * cookie that scripts can't read, so the preview's own "Keep this site" link works without it.
 * @param blogId The preview site, from the claim link.
 * @param claimSecret The claim secret, from the claim link. Without it, the request succeeds only if this browser kept the cookie.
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
 * Keeps a preview site that an app made for a visitor who wasn't signed in, using the claim secret
 * from its claim link. The preview moves to the signed-in user, unlaunched and private.
 * @param blogId The preview site, from the claim link.
 * @param claimSecret The claim secret, from the claim link. Without it, WordPress.com reads the one it saved in a cookie when this browser made the preview.
 * @param anonId The visitor's signed-out Tracks ID, so the claim links that visit to the account.
 */
export async function claimPreviewSiteWithSession(
	blogId: number,
	claimSecret?: string | null,
	anonId?: string | null
): Promise< PreviewSiteClaim > {
	return wpcom.req.post(
		{
			path: `/wow-funnel/preview-sites/${ blogId }/claim-session`,
			apiNamespace: 'wpcom/v2',
		},
		{
			...( claimSecret && { claim_secret: claimSecret } ),
			...( anonId && { anon_id: anonId } ),
		}
	);
}
