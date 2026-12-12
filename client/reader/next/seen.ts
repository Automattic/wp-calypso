import { useEffect, useRef } from 'react';
import {
	isPostAnAFKPost,
	useCanMarkSeen,
	useMarkAsSeenBlogMutation,
	useMarkAsSeenMutation,
} from 'calypso/reader/data/seen-posts';
import { useSiteSubscriptions } from 'calypso/reader/data/site-subscriptions';
import type { Post } from 'calypso/reader/data/post/cache';

/**
 * Whether to skip the post. AFK posts can't be marked as seen, and the Reader always
 * shows them as seen, so they would otherwise open on every visit.
 */
export function isSeen( post: Post ): boolean {
	return Boolean( post.is_seen ) || isPostAnAFKPost( post );
}

/**
 * Marks the post as seen, once, if the user can mark it.
 */
export function useMarkSeenOnView( post: Post | undefined ) {
	// Only subscribed posts can be marked, and the sidebar that loads them isn't on this page.
	useSiteSubscriptions( { fetchAllPages: true } );
	const canMarkSeen = useCanMarkSeen( {
		feedId: post?.feed_ID,
		blogId: post?.is_external ? undefined : post?.site_ID,
		post,
	} );
	const { mutate: markFeedPost } = useMarkAsSeenMutation();
	const { mutate: markBlogPost } = useMarkAsSeenBlogMutation();
	const markedId = useRef< unknown >( null );

	useEffect( () => {
		if ( ! post || ! canMarkSeen || post.is_seen || markedId.current === post.global_ID ) {
			return;
		}
		markedId.current = post.global_ID;
		const globalIds = post.global_ID ? [ String( post.global_ID ) ] : [];
		if ( post.feed_ID && post.feed_item_ID ) {
			markFeedPost( {
				feedId: Number( post.feed_ID ),
				feedItemIds: [ Number( post.feed_item_ID ) ],
				globalIds,
			} );
		} else if ( post.site_ID && ! post.is_external ) {
			markBlogPost( {
				blogId: Number( post.site_ID ),
				postIds: [ Number( post.ID ) ],
				globalIds,
			} );
		}
	}, [ post, canMarkSeen, markFeedPost, markBlogPost ] );
}
