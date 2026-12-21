import { wpcom } from '../wpcom-fetcher';
import type { WpcomGiftClaimResult } from './types';

export async function claimWpcomGift(
	blogId: number,
	key: string,
	targetBlogId: number
): Promise< WpcomGiftClaimResult > {
	return wpcom.req.post(
		{
			path: `/gifts/${ blogId }/claim`,
			apiNamespace: 'wpcom/v2',
		},
		{ key, target_blog_id: targetBlogId }
	);
}
