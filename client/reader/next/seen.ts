import { useEffect, useRef } from 'react';
import { isPostAnAFKPost, useCanMarkSeen, useMarkPostSeen } from 'calypso/reader/data/seen-posts';
import { useSiteSubscriptions } from 'calypso/reader/data/site-subscriptions';
import { useSelector } from 'calypso/state';
import { getPreference } from 'calypso/state/preferences/selectors';
import type { Post } from 'calypso/reader/data/post/cache';

/**
 * Returns a check for the posts to skip. AFK posts can't be marked as seen, and the
 * Reader always shows them as seen, so they would otherwise open on every visit.
 * Nothing is skipped for a user who turned seen posts off.
 */
export function useIsSeen(): ( post: Post ) => boolean {
	// Not `useSeenPostsPreferenceEnabled()`, which is false until the preferences load:
	// a post the user has already read would open meanwhile.
	const isEnabled = useSelector( ( state ) => getPreference( state, 'reader-seen-posts' ) ?? true );
	return ( post ) => isEnabled && ( Boolean( post.is_seen ) || isPostAnAFKPost( post ) );
}

/**
 * Marks the post as seen once, when it opens, and returns a function to mark it
 * either way after that, or `null` if the user can't mark it.
 */
export function useMarkSeenOnView( post: Post | undefined ) {
	// Only subscribed posts can be marked, and the sidebar that loads them isn't on this page.
	useSiteSubscriptions( { fetchAllPages: true } );
	const canMarkSeen = useCanMarkSeen( {
		feedId: post?.feed_ID,
		blogId: post?.is_external ? undefined : post?.site_ID,
		post,
	} );
	const markPostSeen = useMarkPostSeen();

	const openedId = useRef< unknown >( null );
	useEffect( () => {
		if ( ! post || ! canMarkSeen || openedId.current === post.global_ID ) {
			return;
		}
		// Also for a post that's already seen, or marking it as unseen would undo itself.
		openedId.current = post.global_ID;
		if ( ! post.is_seen ) {
			markPostSeen( post, true );
		}
	} );

	return post && canMarkSeen ? ( isSeen: boolean ) => markPostSeen( post, isSeen ) : null;
}
