import { postLikesQuery, readerPostQuery } from '@automattic/api-queries';
import { useQueries, useQuery } from '@tanstack/react-query';
import { createElement, useMemo } from 'react';
import {
	needsSlowNormalization,
	runFastRules,
	runSlowRules,
} from 'calypso/reader/data/post/normalization';
import readerContentWidth from 'calypso/reader/lib/content-width';
import { isSavedSnapshotPost, keyForPost, keyToString } from 'calypso/reader/post-key';
import { updateConversationFollowStatus } from 'calypso/state/reader/conversations/actions';
import { CONVERSATION_FOLLOW_STATUS } from 'calypso/state/reader/conversations/follow-status';
import type { ReadPost as ApiPost, ReadPostKey } from '@automattic/api-core';
import type { QueryClient } from '@tanstack/react-query';
import type { ComponentType } from 'react';
import type { Dispatch } from 'redux';

export type Post = Partial< ApiPost > & Record< string, unknown >;

interface PostCacheData {
	base: Post;
	overlay: Post;
}

interface PostCacheKey {
	blogId?: number | string | null;
	feedId?: number | string | null;
	postId?: number | string | null;
	snapshotId?: string | null;
}

type PostCacheTarget = PostCacheKey | Post | null | undefined;

type PostCacheQueryKey = readonly [ 'read', 'post', 'cache', string ];
const READER_POST_CACHE_QUERY_KEY_PREFIX = [ 'read', 'post', 'cache' ] as const;
const READER_POST_CACHE_QUERY_OPTIONS = {
	staleTime: Infinity,
	meta: { persist: false },
} as const;

const valueToString = ( value: unknown ): string | null => {
	if ( value === undefined || value === null || value === '' ) {
		return null;
	}
	return String( value );
};

// External and shadow-blog feed items often carry `ID: 0`. Treating that as a
// real blog post id creates a shared `blog-0-{site_ID}` alias that collapses
// every item on the feed into one cache entry.
const isValidReaderPostId = ( value: unknown ): boolean => {
	const stringValue = valueToString( value );
	return Boolean( stringValue && stringValue !== '0' );
};

// Same rule as `isValidReaderPostId`, applied to a `feed_item_IDs`-shaped list:
// drop entries that are `0`/missing so they can't form a false shared identity.
const validReaderPostIds = ( values: unknown ): string[] =>
	Array.isArray( values )
		? values
				.map( valueToString )
				.filter( ( value ): value is string => isValidReaderPostId( value ) )
		: [];

const postKeyStringFromKey = ( postKey: PostCacheKey ): string | null => {
	return keyToString( postKey );
};

const postKeyStringFromPost = ( post: Post ): string | null => {
	return keyToString( keyForPost( post ) );
};

const postKeyStringsFromPost = ( post: Post ): string[] => {
	// A snapshot's `ID` isn't a post ID and its feed is `0`, so the numeric keys
	// below would collide with other snapshots.
	if ( isSavedSnapshotPost( post ) ) {
		const keyString = postKeyStringFromPost( post );
		return keyString ? [ keyString ] : [];
	}

	const keyStrings = new Set< string >();
	const siteId = valueToString( post.site_ID );
	const postId = valueToString( post.ID );
	const feedId = valueToString( post.feed_ID );
	const feedItemId = valueToString( post.feed_item_ID );
	// `feed_item_IDs` entries are treated the same as `feed_item_ID`: a `0` means
	// "no id assigned", not a real id, so it must not form a shared alias either.
	const feedItemIds = validReaderPostIds( post.feed_item_IDs );

	if ( feedId && isValidReaderPostId( post.feed_item_ID ) ) {
		keyStrings.add( `feed-${ feedItemId }-${ feedId }` );
	}
	if ( feedId ) {
		feedItemIds.forEach( ( currentFeedItemId ) => {
			keyStrings.add( `feed-${ currentFeedItemId }-${ feedId }` );
		} );
	}

	if ( Boolean( post.is_external ) && isValidReaderPostId( post.ID ) ) {
		const externalFeedId = feedId ?? siteId;
		if ( externalFeedId ) {
			keyStrings.add( `feed-${ postId }-${ externalFeedId }` );
		}
	}

	if ( siteId && isValidReaderPostId( post.ID ) && ! post.is_external ) {
		keyStrings.add( `blog-${ postId }-${ siteId }` );
	}

	return [ ...keyStrings ];
};

const isPostCacheKey = ( target: PostCacheTarget ): target is PostCacheKey => {
	return (
		typeof target === 'object' &&
		target !== null &&
		( 'postId' in target || 'blogId' in target || 'feedId' in target || 'snapshotId' in target )
	);
};

const postCacheKeyString = ( target: PostCacheTarget ): string | null => {
	if ( ! target ) {
		return null;
	}
	if ( isPostCacheKey( target ) ) {
		return postKeyStringFromKey( target );
	}
	return postKeyStringFromPost( target );
};

const postCacheQueryKey = ( target: PostCacheTarget ): PostCacheQueryKey => {
	return [ 'read', 'post', 'cache', postCacheKeyString( target ) ?? 'unknown' ] as const;
};

const postCacheQueryKeyFromString = ( keyString: string ): PostCacheQueryKey => {
	return [ 'read', 'post', 'cache', keyString ] as const;
};

const mergePost = ( base: Post | null | undefined, patch: Post | null | undefined ): Post => {
	if ( ! base ) {
		return { ...( patch ?? {} ) };
	}
	if ( ! patch ) {
		return { ...base };
	}
	return {
		...base,
		...patch,
		...( base.discussion || patch.discussion
			? {
					discussion: {
						...( ( base.discussion as Post | undefined ) ?? {} ),
						...( ( patch.discussion as Post | undefined ) ?? {} ),
					},
				}
			: {} ),
	};
};

const mergePostCacheData = ( data: PostCacheData | null | undefined ): Post | null => {
	if ( ! data ) {
		return null;
	}
	return mergePost( data.base, data.overlay );
};

const ensurePostCacheQueryDefaults = ( queryClient: QueryClient ) => {
	queryClient.setQueryDefaults(
		READER_POST_CACHE_QUERY_KEY_PREFIX,
		READER_POST_CACHE_QUERY_OPTIONS
	);
};

const valuesMatch = ( left: unknown, right: unknown ): boolean => {
	const leftString = valueToString( left );
	const rightString = valueToString( right );
	return Boolean( leftString && rightString && leftString === rightString );
};

const arrayIncludesMatchingValue = ( values: unknown, target: unknown ): boolean => {
	return Array.isArray( values ) && values.some( ( value ) => valuesMatch( value, target ) );
};

const arraysShareMatchingValue = ( left: unknown, right: unknown ): boolean => {
	return (
		Array.isArray( left ) &&
		Array.isArray( right ) &&
		left.some( ( leftValue ) =>
			right.some( ( rightValue ) => valuesMatch( leftValue, rightValue ) )
		)
	);
};

const postMatchesKey = ( post: Post, key: PostCacheKey ): boolean => {
	if ( key.snapshotId ) {
		return postKeyStringFromPost( post ) === postKeyStringFromKey( key );
	}

	if ( key.blogId && key.postId ) {
		return (
			isValidReaderPostId( key.postId ) &&
			isValidReaderPostId( post.ID ) &&
			valuesMatch( post.site_ID, key.blogId ) &&
			valuesMatch( post.ID, key.postId )
		);
	}

	if ( key.feedId && key.postId ) {
		if ( ! isValidReaderPostId( key.postId ) || ! valuesMatch( post.feed_ID, key.feedId ) ) {
			return false;
		}

		if (
			isValidReaderPostId( post.feed_item_ID ) &&
			valuesMatch( post.feed_item_ID, key.postId )
		) {
			return true;
		}

		return arrayIncludesMatchingValue( post.feed_item_IDs, key.postId );
	}

	return false;
};

const postsShareIdentity = ( left: Post, right: Post ): boolean => {
	if ( valuesMatch( left.global_ID, right.global_ID ) ) {
		return true;
	}
	if ( isSavedSnapshotPost( left ) || isSavedSnapshotPost( right ) ) {
		return false;
	}
	if (
		isValidReaderPostId( left.ID ) &&
		isValidReaderPostId( right.ID ) &&
		valuesMatch( left.site_ID, right.site_ID ) &&
		valuesMatch( left.ID, right.ID )
	) {
		return true;
	}
	// `feed_item_ID: 0` means "no id assigned" (common for older externally-crawled
	// items), not a real, matching id — every such item on a feed shares that `0`,
	// so it must never be treated as shared identity. Mirrors the `isValidReaderPostId`
	// guard above for `ID`.
	if (
		valuesMatch( left.feed_ID, right.feed_ID ) &&
		( ( isValidReaderPostId( left.feed_item_ID ) &&
			isValidReaderPostId( right.feed_item_ID ) &&
			valuesMatch( left.feed_item_ID, right.feed_item_ID ) ) ||
			( isValidReaderPostId( right.feed_item_ID ) &&
				arrayIncludesMatchingValue( left.feed_item_IDs, right.feed_item_ID ) ) ||
			( isValidReaderPostId( left.feed_item_ID ) &&
				arrayIncludesMatchingValue( right.feed_item_IDs, left.feed_item_ID ) ) ||
			arraysShareMatchingValue(
				validReaderPostIds( left.feed_item_IDs ),
				validReaderPostIds( right.feed_item_IDs )
			) )
	) {
		return true;
	}

	return false;
};

const cacheEntryMatchesTarget = ( post: Post, target: PostCacheTarget ): boolean => {
	if ( ! target ) {
		return false;
	}
	if ( isPostCacheKey( target ) ) {
		return postMatchesKey( post, target );
	}
	return postsShareIdentity( post, target );
};

const getMatchingCacheKeyStrings = (
	queryClient: QueryClient,
	target: PostCacheTarget
): string[] => {
	const matchingKeyStrings = new Set< string >();
	const targetKeyString = postCacheKeyString( target );
	const targetQueryData = targetKeyString
		? queryClient.getQueryData< PostCacheData >( postCacheQueryKeyFromString( targetKeyString ) )
		: null;

	if ( targetQueryData ) {
		matchingKeyStrings.add( targetKeyString as string );
	}

	const cacheQueries = queryClient.getQueriesData< PostCacheData >( {
		queryKey: READER_POST_CACHE_QUERY_KEY_PREFIX,
	} );

	for ( const [ queryKey, current ] of cacheQueries ) {
		const merged = mergePostCacheData( current );
		const keyString = ( queryKey as PostCacheQueryKey )[ 3 ];
		if ( merged && keyString && cacheEntryMatchesTarget( merged, target ) ) {
			matchingKeyStrings.add( keyString );
		}
	}

	return [ ...matchingKeyStrings ];
};

export const upsertPostCache = (
	queryClient: QueryClient,
	posts: Array< Post | null | undefined >
) => {
	ensurePostCacheQueryDefaults( queryClient );

	const validPosts = posts.filter( Boolean ) as Post[];
	const keyStringsByPost = new Map(
		validPosts.map( ( post ) => [ post, new Set( postKeyStringsFromPost( post ) ) ] )
	);
	const cacheQueries = queryClient.getQueriesData< PostCacheData >( {
		queryKey: READER_POST_CACHE_QUERY_KEY_PREFIX,
	} );

	for ( const [ queryKey, current ] of cacheQueries ) {
		const merged = mergePostCacheData( current );
		const keyString = ( queryKey as PostCacheQueryKey )[ 3 ];
		if ( ! merged || ! keyString ) {
			continue;
		}

		validPosts.forEach( ( post ) => {
			if ( cacheEntryMatchesTarget( merged, post ) ) {
				keyStringsByPost.get( post )?.add( keyString );
			}
		} );
	}

	validPosts.forEach( ( post ) => {
		keyStringsByPost.get( post )?.forEach( ( keyString ) => {
			queryClient.setQueryData< PostCacheData >(
				postCacheQueryKeyFromString( keyString ),
				( current ) => ( {
					base: mergePost( current?.base, post ),
					overlay: current?.overlay ?? {},
				} )
			);
		} );
	} );
};

export const getCachedPost = ( queryClient: QueryClient, target: PostCacheTarget ): Post | null => {
	const keyString = postCacheKeyString( target );
	if ( ! keyString ) {
		return null;
	}
	return (
		mergePostCacheData(
			queryClient.getQueryData< PostCacheData >( postCacheQueryKey( target ) )
		) ?? null
	);
};

export const updateCachedPost = (
	queryClient: QueryClient,
	target: PostCacheTarget,
	patch: ( post: Post | null ) => Post
) => {
	ensurePostCacheQueryDefaults( queryClient );

	getMatchingCacheKeyStrings( queryClient, target ).forEach( ( keyString ) => {
		queryClient.setQueryData< PostCacheData >(
			postCacheQueryKeyFromString( keyString ),
			( current ) => {
				const merged = mergePostCacheData( current );
				if ( ! current || ! merged ) {
					return current;
				}
				const nextPatch = patch( merged );
				return {
					base: current.base,
					overlay: mergePost( current.overlay, nextPatch ),
				};
			}
		);
	} );
};

export const updateCachedPostsMatching = (
	queryClient: QueryClient,
	predicate: ( post: Post ) => boolean,
	patch: ( post: Post ) => Post
) => {
	ensurePostCacheQueryDefaults( queryClient );

	const cacheQueries = queryClient.getQueriesData< PostCacheData >( {
		queryKey: READER_POST_CACHE_QUERY_KEY_PREFIX,
	} );

	for ( const [ queryKey, current ] of cacheQueries ) {
		const merged = mergePostCacheData( current );
		if ( ! merged || ! predicate( merged ) ) {
			continue;
		}

		queryClient.setQueryData< PostCacheData >( queryKey, {
			base: current?.base ?? {},
			overlay: mergePost( current?.overlay, patch( merged ) ),
		} );
	}
};

const numberValue = ( value: unknown ): number | null => {
	if ( value === undefined || value === null || value === '' ) {
		return null;
	}

	const number = Number( value );
	return Number.isFinite( number ) ? number : null;
};

const seedPostLikesQueries = (
	queryClient: QueryClient,
	posts: Array< Post | null | undefined >
) => {
	for ( const post of posts ) {
		if ( ! post || post.is_external ) {
			continue;
		}

		const siteId = numberValue( post.site_ID );
		const postId = numberValue( post.ID );
		if ( ! siteId || ! postId ) {
			continue;
		}

		const query = postLikesQuery( siteId, postId );
		queryClient.setQueryDefaults( query.queryKey, {
			staleTime: query.staleTime,
			refetchInterval: query.refetchInterval,
			refetchOnWindowFocus: query.refetchOnWindowFocus,
			meta: query.meta,
		} );
		const key = query.queryKey;
		if ( queryClient.getQueryData( key ) ) {
			continue;
		}

		queryClient.setQueryData(
			key,
			{
				found: numberValue( post.like_count ) ?? 0,
				iLike: Boolean( post.i_like ),
				likes: [],
			},
			{ updatedAt: 0 }
		);
	}
};

const hideRejections = ( promise: Promise< Post > ) => promise.catch( () => null );

type SlowNormalizationQueue = {
	postsByKey: Map< string, Post >;
	scheduled: boolean;
};

const slowNormalizationQueues = new WeakMap< QueryClient, SlowNormalizationQueue >();

const cacheKeyForPost = ( post: Post ): string | null => {
	if ( typeof post.global_ID === 'string' && post.global_ID ) {
		return post.global_ID;
	}

	const key = keyForPost( post );
	if ( ! key ) {
		return null;
	}

	return JSON.stringify( key );
};

export const normalizePostsForCache = ( posts: Array< Post | null | undefined > ) =>
	posts
		.filter( Boolean )
		.filter( ( post ) => ! post?._should_reload )
		.map( ( post ) => runFastRules( post ) as Post );

export const syncNormalizedPostCache = (
	queryClient: QueryClient,
	normalizedPosts: Array< Post | null | undefined >
) => {
	upsertPostCache( queryClient, normalizedPosts );
	seedPostLikesQueries( queryClient, normalizedPosts );
};

const scheduleSlowNormalization = ( queryClient: QueryClient, normalizedPosts: Post[] ) => {
	const postsNeedingSlowNormalization = normalizedPosts.filter( needsSlowNormalization );
	if ( ! postsNeedingSlowNormalization.length ) {
		return;
	}

	let queue = slowNormalizationQueues.get( queryClient );
	if ( ! queue ) {
		queue = { postsByKey: new Map(), scheduled: false };
		slowNormalizationQueues.set( queryClient, queue );
	}

	for ( const post of postsNeedingSlowNormalization ) {
		const key = cacheKeyForPost( post );
		if ( key ) {
			queue.postsByKey.set( key, post );
		}
	}

	if ( queue.scheduled ) {
		return;
	}

	queue.scheduled = true;
	void Promise.resolve().then( () => {
		const posts = [ ...queue.postsByKey.values() ];
		queue.postsByKey.clear();
		queue.scheduled = false;

		void Promise.all( posts.map( ( post ) => hideRejections( runSlowRules( post ) ) ) ).then(
			( processedPosts ) => {
				syncNormalizedPostCache( queryClient, processedPosts.filter( Boolean ) );
			}
		);
	} );
};

export const syncNormalizedPostsToCache = (
	queryClient: QueryClient,
	normalizedPosts: Array< Post | null | undefined >
) => {
	const validPosts = normalizedPosts.filter( Boolean ) as Post[];
	syncNormalizedPostCache( queryClient, validPosts );
	scheduleSlowNormalization( queryClient, validPosts );
};

function reloadPostIntoCache( queryClient: QueryClient, post: Post ) {
	const railcar = post.railcar;
	const postKey = keyForPost( post ) as ReadPostKey;

	if (
		! postKey?.postId ||
		( ! ( 'blogId' in postKey && postKey.blogId ) && ! ( 'feedId' in postKey && postKey.feedId ) )
	) {
		return;
	}

	void queryClient
		.fetchQuery( { ...readerPostQuery( postKey, readerContentWidth() ), staleTime: 0 } )
		.then( ( data ) =>
			syncPostCache( queryClient, [ { ...data, ...( railcar ? { railcar } : {} ) } ] )
		)
		.catch( () => null );
}

export function syncPostCache( queryClient: QueryClient, posts: Array< Post | null | undefined > ) {
	const normalizedPosts = posts.reduce< Post[] >( ( normalized, post ) => {
		if ( ! post ) {
			return normalized;
		}

		if ( post._should_reload ) {
			reloadPostIntoCache( queryClient, post );
			return normalized;
		}

		normalized.push( runFastRules( post ) as Post );
		return normalized;
	}, [] );
	syncNormalizedPostsToCache( queryClient, normalizedPosts );
}

export const syncConversationFollowStatus = (
	dispatch: Dispatch,
	posts: Array< Post | null | undefined >
) => {
	for ( const post of posts ) {
		if ( ! post?.is_following_conversation ) {
			continue;
		}

		const siteId = numberValue( post.site_ID );
		const postId = numberValue( post.ID );
		if ( ! siteId || ! postId ) {
			continue;
		}

		dispatch(
			updateConversationFollowStatus( {
				siteId,
				postId,
				followStatus: CONVERSATION_FOLLOW_STATUS.following,
			} )
		);
	}
};

export const useCachedPost = ( target: PostCacheTarget ): Post | null => {
	// Cache-only read. UI that can fetch missing posts should use usePost instead.
	const query = useQuery< PostCacheData | null >( {
		queryKey: postCacheQueryKey( target ),
		queryFn: () => Promise.resolve( null ),
		enabled: false,
		...READER_POST_CACHE_QUERY_OPTIONS,
	} );

	return useMemo( () => mergePostCacheData( query.data ), [ query.data ] );
};

export const useCachedPosts = ( targets: PostCacheTarget[] ): Array< Post | null > => {
	const queries = useQueries( {
		queries: targets.map( ( target ) => ( {
			queryKey: postCacheQueryKey( target ),
			queryFn: () => Promise.resolve( null ),
			enabled: false,
			...READER_POST_CACHE_QUERY_OPTIONS,
		} ) ),
	} );

	// Derived inline: `useQueries` returns a fresh array each render, so memoizing
	// on it trips @tanstack/query/no-unstable-deps without buying anything.
	return queries.map( ( query ) =>
		mergePostCacheData( query.data as PostCacheData | null | undefined )
	);
};

interface WithCachedPostProps {
	post?: Post | null;
}

export const withCachedPost =
	< Props extends WithCachedPostProps >( getTarget: ( props: Props ) => PostCacheTarget ) =>
	( WrappedComponent: ComponentType< Props > ) => {
		const CachedPostContainer = ( props: Props ) => {
			const cachedPost = useCachedPost( getTarget( props ) );
			const nextProps = {
				...props,
				post: props.post ?? cachedPost,
			} as Props;

			return createElement( WrappedComponent, nextProps );
		};

		CachedPostContainer.displayName = `withCachedPost(${
			WrappedComponent.displayName || WrappedComponent.name || 'Component'
		})`;

		return CachedPostContainer;
	};
