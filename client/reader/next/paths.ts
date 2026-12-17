interface PostIds {
	feedId?: number | string;
	blogId?: number | string;
	postId?: number | string;
}

export const NEXT_PATH = '/reader/next';

/**
 * The path that opens the post on this page, or `null` if the post has no feed or site.
 * The IDs are the same as in the Reader's own post links.
 */
export function getPostPath( { feedId, blogId, postId }: PostIds ): string | null {
	if ( ! postId || ! ( feedId || blogId ) ) {
		return null;
	}
	return feedId
		? `${ NEXT_PATH }/feeds/${ feedId }/posts/${ postId }`
		: `${ NEXT_PATH }/blogs/${ blogId }/posts/${ postId }`;
}
