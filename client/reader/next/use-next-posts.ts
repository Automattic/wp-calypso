import { useEffect, useState } from 'react';
import { usePost } from 'calypso/reader/data/post';
import { useCachedPosts, type Post } from 'calypso/reader/data/post/cache';
import {
	isPaddingStreamItem,
	usePaginatedStream,
	type StreamItem,
} from 'calypso/reader/data/stream';
import { keyToString } from 'calypso/reader/post-key';
import { getPostPath } from './paths';
import { useIsSeen } from './seen';
import type { ReadPostKey } from '@automattic/api-core';

/** The same page size as Recent, so both share cached pages. */
const PER_PAGE = 15;

/** Fetch more posts when this few are left, so there's always one to preload. */
const FETCH_MORE_THRESHOLD = 5;

/** Stop looking for unread posts after this many read ones in a row. */
const MAX_SEEN_IN_A_ROW = 150;

export interface NextPost {
	key: string;
	/** The post to show. */
	post: Post;
	/** The post in the feed, which differs from the one to show for cross-posts. */
	feedPost: Post;
}

export interface FeedEntry extends Omit< NextPost, 'post' > {
	path: string;
	position: number;
	postKey: ReadPostKey;
	isXPost: boolean;
}

function getEntry( item: StreamItem, feedPost: Post | null ) {
	const { xPostMetadata } = item;
	const isXPost = Boolean( xPostMetadata?.blogId && xPostMetadata.postId );
	const postKey = (
		isXPost ? { blogId: xPostMetadata?.blogId, postId: xPostMetadata?.postId } : item
	) as ReadPostKey;
	const key = keyToString( postKey );
	const path = getPostPath( postKey );
	return key && path && feedPost ? { key, path, postKey, feedPost, isXPost } : null;
}

/**
 * The entry with the post to show, or `undefined` while a cross-post's original loads.
 * Without access to the original, the cross-post itself shows.
 */
function withPost( entry: FeedEntry | undefined, post: Post | undefined ): NextPost | undefined {
	if ( ! entry || ( entry.isXPost && ! post ) ) {
		return undefined;
	}
	const { key, feedPost } = entry;
	return { key, feedPost, post: post && ! post.is_error ? post : feedPost };
}

/**
 * The post in the address, or the first unread one in Recent without one, and the
 * unread post after it.
 */
export function useNextPosts( postKey: ReadPostKey | undefined ) {
	const isSeen = useIsSeen();
	const [ pageNumber, setPageNumber ] = useState( 1 );
	const { items, pagination, isRequesting, error } = usePaginatedStream( {
		streamKey: 'recent',
		page: pageNumber,
		perPage: PER_PAGE,
	} );

	// Recent may have cached later pages. Leave those out until this page reaches them,
	// or the pages in between would be skipped. Short pages are padded, hence the filter.
	const loadedItems = items
		.slice( 0, pageNumber * PER_PAGE )
		.filter( ( item ): item is StreamItem => ! isPaddingStreamItem( item ) );
	const cachedPosts = useCachedPosts( loadedItems );
	// A page's posts reach the cache one render after the page itself.
	const lastPagePosts = cachedPosts.slice( ( pageNumber - 1 ) * PER_PAGE );
	const isSyncing = lastPagePosts.length > 0 && lastPagePosts.every( ( post ) => ! post );

	// New posts push others to the next page between requests, so a post can be on two.
	const entriesByKey = new Map< string, FeedEntry >();
	loadedItems.forEach( ( item, index ) => {
		const entry = getEntry( item, cachedPosts[ index ] );
		if ( entry && ! entriesByKey.has( entry.key ) ) {
			entriesByKey.set( entry.key, { ...entry, position: entriesByKey.size } );
		}
	} );
	const entries = [ ...entriesByKey.values() ];
	const isUnread = ( { feedPost }: FeedEntry ) => ! isSeen( feedPost );

	const currentKey = postKey ? keyToString( postKey ) : entries.find( isUnread )?.key;
	const currentEntry = currentKey ? entriesByKey.get( currentKey ) : undefined;
	// The post in the address may not be in the feed: the link can come from someone who
	// follows other sites, or the post can be on a page that isn't loaded yet.
	const { data: currentPost } = usePost( postKey ?? currentEntry?.postKey );
	const linkedPost: NextPost | undefined =
		postKey && currentKey && currentPost && ! currentPost.is_error
			? { key: currentKey, post: currentPost, feedPost: currentPost }
			: undefined;
	const current = currentEntry ? withPost( currentEntry, currentPost ) : linkedPost;

	// For a post outside the feed, that's the first unread one in the feed.
	const currentPosition = currentEntry?.position ?? -1;
	const unreadAhead = entries.slice( currentPosition + 1 ).filter( isUnread );
	const upcomingEntry: FeedEntry | undefined = unreadAhead[ 0 ];
	const { data: upcomingPost } = usePost( upcomingEntry?.postKey );

	const lastUnreadPosition = unreadAhead.at( -1 )?.position ?? currentPosition;
	const shouldLoadMore =
		! isSyncing &&
		! error &&
		unreadAhead.length < FETCH_MORE_THRESHOLD &&
		entries.length - 1 - lastUnreadPosition < MAX_SEEN_IN_A_ROW &&
		pageNumber < pagination.totalPages;
	useEffect( () => {
		if ( shouldLoadMore && ! isRequesting ) {
			setPageNumber( pageNumber + 1 );
		}
	}, [ shouldLoadMore, isRequesting, pageNumber ] );

	return {
		current,
		/** The address of the first unread post, when the address has no post yet. */
		firstPath: ! postKey && current ? currentEntry?.path : undefined,
		upcoming: withPost( upcomingEntry, upcomingPost ),
		upcomingEntry,
		isUnavailable: ! currentEntry && Boolean( currentPost?.is_error ),
		isLoading: Boolean( postKey ?? currentEntry ) || isRequesting || isSyncing || shouldLoadMore,
		hasPosts: entries.length > 0,
		error,
	};
}
