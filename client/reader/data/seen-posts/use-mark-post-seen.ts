import {
	useMarkAsSeenBlogMutation,
	useMarkAsSeenMutation,
	useMarkAsUnseenBlogMutation,
	useMarkAsUnseenMutation,
} from './use-mutations';
import type { Post } from 'calypso/reader/data/post/cache';

/**
 * Returns a function that marks a post as seen or unseen, by its feed item or, for a
 * post without one, by its site. Check `useCanMarkSeen()` first.
 */
export function useMarkPostSeen() {
	const { mutate: markFeedPostSeen } = useMarkAsSeenMutation();
	const { mutate: markFeedPostUnseen } = useMarkAsUnseenMutation();
	const { mutate: markBlogPostSeen } = useMarkAsSeenBlogMutation();
	const { mutate: markBlogPostUnseen } = useMarkAsUnseenBlogMutation();

	return ( post: Post, isSeen: boolean ) => {
		const globalIds = post.global_ID ? [ String( post.global_ID ) ] : [];
		if ( post.feed_ID && post.feed_item_ID ) {
			( isSeen ? markFeedPostSeen : markFeedPostUnseen )( {
				feedId: Number( post.feed_ID ),
				feedItemIds: [ Number( post.feed_item_ID ) ],
				globalIds,
			} );
		} else if ( post.site_ID && ! post.is_external ) {
			( isSeen ? markBlogPostSeen : markBlogPostUnseen )( {
				blogId: Number( post.site_ID ),
				postIds: [ Number( post.ID ) ],
				globalIds,
			} );
		}
	};
}
