import { useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useCallback, useSyncExternalStore } from 'react';
import { useFollowSite, useUnfollowSite } from 'calypso/reader/data/site-subscriptions';
import type { RecommendedBlog } from 'calypso/reader/onboarding-rsm/recommended-blogs';

function createFollowQueue() {
	let pendingFeedIds: ReadonlySet< number > = new Set();
	let lastAction: Promise< unknown > = Promise.resolve();
	const listeners = new Set< () => void >();

	const setPending = ( feedId: number, isPending: boolean ) => {
		const next = new Set( pendingFeedIds );
		if ( isPending ) {
			next.add( feedId );
		} else {
			next.delete( feedId );
		}
		pendingFeedIds = next;
		listeners.forEach( ( listener ) => listener() );
	};

	return {
		getPendingFeedIds: () => pendingFeedIds,
		subscribe: ( listener: () => void ) => {
			listeners.add( listener );
			return () => {
				listeners.delete( listener );
			};
		},
		add: ( feedId: number, action: () => Promise< unknown > ) => {
			if ( pendingFeedIds.has( feedId ) ) {
				return;
			}
			setPending( feedId, true );
			lastAction = lastAction
				.then( action )
				.catch( () => undefined ) // The shared mutation hooks display the error notice.
				.finally( () => setPending( feedId, false ) );
		},
	};
}

// Actions outlive the component: Search unmounts it when a term is entered. A
// failed action restores its snapshot of the whole subscriptions cache, so the
// queue has to last as long as that cache.
const followQueues = new WeakMap< QueryClient, ReturnType< typeof createFollowQueue > >();

function getFollowQueue( queryClient: QueryClient ) {
	let queue = followQueues.get( queryClient );
	if ( ! queue ) {
		queue = createFollowQueue();
		followQueues.set( queryClient, queue );
	}
	return queue;
}

export function useRecommendedBlogFollowActions( source?: string ) {
	const { mutateAsync: follow } = useFollowSite();
	const { mutateAsync: unfollow } = useUnfollowSite();
	const queue = getFollowQueue( useQueryClient() );
	const pendingFeedIds = useSyncExternalStore(
		queue.subscribe,
		queue.getPendingFeedIds,
		queue.getPendingFeedIds
	);

	const onToggleFollow = useCallback(
		( blog: RecommendedBlog, isFollowing: boolean ) => {
			// Queue before mutateAsync: each optimistic follow snapshots the whole
			// subscriptions cache, even when a TanStack mutation scope pauses its request.
			queue.add( blog.feed_ID, () => {
				const params = { feedUrl: blog.feed_URL, source };
				return isFollowing ? unfollow( params ) : follow( params );
			} );
		},
		[ queue, follow, unfollow, source ]
	);

	return { pendingFeedIds, onToggleFollow };
}
