import { useCallback, useEffect, useRef } from 'react';
import { useMarkAsSeenBlogMutation, useMarkAsSeenMutation } from './use-mutations';
import type { Post } from 'calypso/reader/data/post';

interface UseMarkPostAsSeenParams {
	feedId?: number | string;
	blogId?: number | string;
	post: Post;
	isUnread: boolean;
}

/**
 * Returns a callback that marks the post as seen, if it's one the user can mark and hasn't read.
 */
export function useMarkPostAsSeen( { feedId, blogId, post, isUnread }: UseMarkPostAsSeenParams ) {
	const { mutate: markFeedPost } = useMarkAsSeenMutation();
	const { mutate: markBlogPost } = useMarkAsSeenBlogMutation();
	// Each request lowers the unread counts, so send one until the post turns seen. After that, the
	// user can mark it as unread and read it again.
	const hasRequested = useRef( false );

	useEffect( () => {
		if ( post.is_seen ) {
			hasRequested.current = false;
		}
	}, [ post.is_seen ] );

	return useCallback( () => {
		if ( ! isUnread || hasRequested.current ) {
			return;
		}
		hasRequested.current = true;

		const onError = () => {
			hasRequested.current = false;
		};
		const globalIds = post.global_ID ? [ String( post.global_ID ) ] : [];
		if ( post.feed_item_ID ) {
			markFeedPost(
				{ feedId: Number( feedId ), feedItemIds: [ Number( post.feed_item_ID ) ], globalIds },
				{ onError }
			);
		} else {
			markBlogPost(
				{ blogId: Number( blogId ), postIds: [ Number( post.ID ) ], globalIds },
				{ onError }
			);
		}
	}, [ isUnread, post, feedId, blogId, markFeedPost, markBlogPost ] );
}
