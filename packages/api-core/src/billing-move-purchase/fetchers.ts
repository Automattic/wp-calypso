import { wpcom } from '../wpcom-fetcher';
import type { SiteTransferPreview, SiteTransferTargets } from './types';

/**
 * The most sites `fetchPurchaseSiteTransferTargets()` can check in one request.
 */
export const SITE_TRANSFER_MAX_TARGETS = 50;

export async function fetchPurchaseSiteTransferPreview(
	purchaseId: number,
	targetBlogId: number
): Promise< SiteTransferPreview > {
	return wpcom.req.get(
		{
			path: `/upgrades/${ purchaseId }/site-transfer/preview`,
			apiNamespace: 'wpcom/v2',
		},
		{ target_blog_id: targetBlogId }
	);
}

export async function fetchPurchaseSiteTransferTargets(
	purchaseId: number,
	targetBlogIds: number[]
): Promise< SiteTransferTargets > {
	return wpcom.req.get(
		{
			path: `/upgrades/${ purchaseId }/site-transfer/targets`,
			apiNamespace: 'wpcom/v2',
		},
		{ target_blog_ids: targetBlogIds }
	);
}
