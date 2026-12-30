import { wpcom } from '../wpcom-fetcher';
import type { CreateReadShareCodeParams, ReadShareCodeResponse } from './types';

/**
 * Get the share code that links the current user to a post, creating it on first use.
 * The endpoint returns the same code for the same user and post until the user turns
 * sharing off, which revokes it.
 */
export const createReadShareCode = ( {
	blogId,
	postId,
}: CreateReadShareCodeParams ): Promise< ReadShareCodeResponse > =>
	wpcom.req.post(
		{
			path: '/me/share-codes/new',
			apiVersion: '1.1',
		},
		{ blog_id: blogId, post_id: postId }
	);
