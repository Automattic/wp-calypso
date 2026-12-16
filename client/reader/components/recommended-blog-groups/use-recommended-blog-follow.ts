import { useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useSyncExternalStore } from 'react';
import { useFollowSite, useUnfollowSite } from 'calypso/reader/data/site-subscriptions';
import { recordFollow, recordUnfollow } from 'calypso/reader/stats';
import type { RecommendedBlog } from 'calypso/reader/onboarding-rsm/recommended-blogs';

function createFollowQueue() {
	const pendingFeedIds = new Set< number >();
	const listeners = new Set< () => void >();
	let lastAction: Promise< unknown > = Promise.resolve();

	const notify = () => listeners.forEach( ( listener ) => listener() );

	return {
		isPending: ( feedId: number ) => pendingFeedIds.has( feedId ),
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
			pendingFeedIds.add( feedId );
			notify();
			lastAction = lastAction
				.then( action )
				.catch( () => undefined ) // The shared mutation hooks display the error notice.
				.finally( () => {
					pendingFeedIds.delete( feedId );
					notify();
				} );
		},
	};
}

// Actions outlive the component: Search unmounts it when a term is entered. A
// failed action restores its snapshot of the whole subscriptions cache, so the
// queue has to last as long as that cache. Follows made elsewhere in the Reader
// don't go through it.
const followQueues = new WeakMap< QueryClient, ReturnType< typeof createFollowQueue > >();

function getFollowQueue( queryClient: QueryClient ) {
	let queue = followQueues.get( queryClient );
	if ( ! queue ) {
		queue = createFollowQueue();
		followQueues.set( queryClient, queue );
	}
	return queue;
}

export function useRecommendedBlogFollow( blog: RecommendedBlog, source?: string ) {
	const { mutateAsync: follow } = useFollowSite();
	const { mutateAsync: unfollow } = useUnfollowSite();
	const queue = getFollowQueue( useQueryClient() );
	const getIsPending = () => queue.isPending( blog.feed_ID );
	const isBusy = useSyncExternalStore( queue.subscribe, getIsPending, getIsPending );

	const toggleFollow = ( isFollowing: boolean ) => {
		const pathname = window.location.pathname + window.location.search;
		// Queue before mutateAsync: each optimistic follow snapshots the whole
		// subscriptions cache, even when a TanStack mutation scope pauses its request.
		queue.add( blog.feed_ID, () => {
			const params = { feedUrl: blog.feed_URL, source };
			const request = isFollowing ? unfollow( params ) : follow( params );
			if ( isFollowing ) {
				recordUnfollow( blog.feed_URL, undefined, { follow_source: source }, pathname );
			} else {
				recordFollow( blog.feed_URL, undefined, { follow_source: source }, pathname );
			}
			return request;
		} );
	};

	return { isBusy, toggleFollow };
}
