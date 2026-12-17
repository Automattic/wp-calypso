/**
 * Data hook for the "Discover new blogs" module (READ-542).
 *
 * Reads the caller's recommendations from `GET /wpcom/v2/reader/new-blogs`
 * (see `readNewBlogsQuery`). The endpoint applies the serve-time
 * public/deleted guard and caps the list; the client hydrates each
 * ( blogId, postId ) per card via `usePost`.
 *
 * The hidden flag is saved to the user's account preferences, with a
 * user-scoped localStorage entry kept as a fallback until the remote save
 * completes. Dismissed blogs are sent to the recommended-sites dismiss endpoint
 * and cached in localStorage on this browser. Seen and opened post keys are
 * persisted per user in localStorage so return visits advance to unseen cards,
 * exclude opened posts and followed blogs, and rotate least-recently-seen cards
 * once the unseen list runs out.
 *
 * See client/reader/new-blogs/README.md.
 */
import { getSiteSubscriptionsFromData, readNewBlogsQuery } from '@automattic/api-queries';
import { isEnabled } from '@automattic/calypso-config';
import { useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useTranslate } from 'i18n-calypso';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useDismissRecommendedSite } from 'calypso/reader/data/recommended-sites';
import { useSiteSubscriptions } from 'calypso/reader/data/site-subscriptions';
import { useDispatch, useSelector } from 'calypso/state';
import { getCurrentUserId } from 'calypso/state/current-user/selectors';
import { errorNotice, successNotice } from 'calypso/state/notices/actions';
import { savePreference } from 'calypso/state/preferences/actions';
import {
	getAllRemotePreferences,
	getPreference,
	preferencesLastFetchedTimestamp,
} from 'calypso/state/preferences/selectors';
import { buildRailcar, type NewBlogRec } from './tracks';
import type { ReadNewBlogsRec } from '@automattic/api-core';

const HIDDEN_PREFERENCE_KEY = 'reader-discover-new-blogs-hidden';
const DISMISSED_STORAGE_KEY = 'reader-new-blogs-dismissed-v1';
const HIDDEN_STORAGE_KEY = 'reader-new-blogs-hidden-v1';
const HISTORY_STORAGE_KEY = 'reader-new-blogs-history-v1';
const MAX_HISTORY_ENTRIES = 200;
const VISIT_WINDOW_MS = 30 * 60 * 1000;

interface NewBlogsHistory {
	seen: string[];
	opened: string[];
}

interface VisitSession {
	lastActiveAt: number;
	history: NewBlogsHistory;
	followToggledBlogs: Set< number >;
}

const EMPTY_HISTORY: NewBlogsHistory = { seen: [], opened: [] };
const visitSessionsByClient = new WeakMap< QueryClient, Map< string, VisitSession > >();

function getOrCreateVisitSession(
	queryClient: QueryClient,
	storageKey: string | null
): VisitSession {
	const now = Date.now();
	if ( ! storageKey ) {
		return {
			lastActiveAt: now,
			history: EMPTY_HISTORY,
			followToggledBlogs: new Set(),
		};
	}
	let sessions = visitSessionsByClient.get( queryClient );
	if ( ! sessions ) {
		sessions = new Map();
		visitSessionsByClient.set( queryClient, sessions );
	}
	const existing = sessions.get( storageKey );
	if ( existing && now - existing.lastActiveAt < VISIT_WINDOW_MS ) {
		existing.lastActiveAt = now;
		return existing;
	}
	const fresh: VisitSession = {
		lastActiveAt: now,
		history: readHistory( storageKey ),
		followToggledBlogs: new Set(),
	};
	sessions.set( storageKey, fresh );
	return fresh;
}

function getUserStorageKey( prefix: string, userId: number | null ): string | null {
	return userId ? `${ prefix }:${ userId }` : null;
}

function getRecKey( rec: Pick< ReadNewBlogsRec, 'blogId' | 'postId' > ): string {
	return `${ rec.blogId }:${ rec.postId }`;
}

function normalizeHistoryKeys( value: unknown ): string[] {
	if ( ! Array.isArray( value ) ) {
		return [];
	}
	const seen = new Set< string >();
	const result: string[] = [];
	for ( let i = value.length - 1; i >= 0; i-- ) {
		const item = value[ i ];
		if ( typeof item === 'string' && ! seen.has( item ) ) {
			seen.add( item );
			result.push( item );
		}
	}
	result.reverse();
	return result.slice( -MAX_HISTORY_ENTRIES );
}

function readHistory( storageKey: string | null ): NewBlogsHistory {
	if ( ! storageKey ) {
		return EMPTY_HISTORY;
	}
	const raw = readStorage< Partial< NewBlogsHistory > | null >( storageKey, null );
	if ( ! raw || typeof raw !== 'object' ) {
		return EMPTY_HISTORY;
	}
	return {
		seen: normalizeHistoryKeys( raw.seen ),
		opened: normalizeHistoryKeys( raw.opened ),
	};
}

function appendRecentKey( keys: string[], key: string ): string[] {
	const next = keys.filter( ( existing ) => existing !== key );
	next.push( key );
	return next.slice( -MAX_HISTORY_ENTRIES );
}

function readStorage< T >( key: string, fallback: T ): T {
	if ( typeof window === 'undefined' ) {
		return fallback;
	}
	try {
		const raw = window.localStorage.getItem( key );
		return raw ? ( JSON.parse( raw ) as T ) : fallback;
	} catch {
		return fallback;
	}
}

function writeStorage( key: string, value: unknown ): void {
	if ( typeof window === 'undefined' ) {
		return;
	}
	try {
		window.localStorage.setItem( key, JSON.stringify( value ) );
	} catch {
		// storage disabled / full — state just won't persist this session
	}
}

function removeStorage( key: string ): void {
	if ( typeof window === 'undefined' ) {
		return;
	}
	try {
		window.localStorage.removeItem( key );
	} catch {
		// storage disabled
	}
}

export interface UseNewBlogsOptions {
	/** False while the module is unmounted (for example, on a single-feed view); re-syncs rotation when returning. */
	isActive?: boolean;
}

export interface UseNewBlogsResult {
	/**
	 * Recommendations to render, unseen first then least-recently-seen, minus
	 * dismissed blogs, followed blogs, and already-opened posts. Empty means
	 * loading, cold-start, or nothing eligible left: the caller renders nothing.
	 */
	recs: NewBlogRec[];
	/** True when the user hid the whole module. */
	isHidden: boolean;
	/** "Not interested": hide every rec from this blog, now and on reload. */
	dismissBlog: ( blogId: number ) => void;
	/** Hide the whole module. */
	hide: () => void;
	/** Record a card impression so subsequent visits advance past it. */
	markSeen: ( rec: Pick< ReadNewBlogsRec, 'blogId' | 'postId' > ) => void;
	/** Record a post open so subsequent visits do not recommend it again. */
	markOpened: ( rec: Pick< ReadNewBlogsRec, 'blogId' | 'postId' > ) => void;
	/** Keep a blog on screen for the rest of this visit after toggling Subscribe. */
	markFollowToggled: ( blogId: number ) => void;
}

export function useNewBlogs( { isActive = true }: UseNewBlogsOptions = {} ): UseNewBlogsResult {
	const translate = useTranslate();
	const dispatch = useDispatch();
	const queryClient = useQueryClient();
	const currentUserId = useSelector( getCurrentUserId );
	const isLoggedIn = currentUserId !== null;
	// `preferences.remoteValues` is persisted to IndexedDB across page loads, so
	// check the non-persisted fetch timestamp to wait for fresh server values.
	const hasFetchedPreferences = Boolean( useSelector( preferencesLastFetchedTimestamp ) );
	const hiddenPreference = useSelector( ( state ) =>
		getPreference( state, HIDDEN_PREFERENCE_KEY )
	) as boolean | null;
	const remoteHiddenPreference = useSelector( ( state ) => {
		const remotePreferences = getAllRemotePreferences( state ) as Record< string, unknown > | null;
		return remotePreferences?.[ HIDDEN_PREFERENCE_KEY ];
	} );
	const userHiddenStorageKey = getUserStorageKey( HIDDEN_STORAGE_KEY, currentUserId );
	const userHistoryStorageKey = getUserStorageKey( HISTORY_STORAGE_KEY, currentUserId );
	const [ dismissedBlogs, setDismissedBlogs ] = useState< Set< number > >(
		() => new Set( readStorage< number[] >( DISMISSED_STORAGE_KEY, [] ) )
	);
	// Snapshot seen/opened history per browser visit (scoped to the QueryClient and
	// bounded by VISIT_WINDOW_MS) so SPA back navigation from a post keeps cards in
	// place while reloads and later visits advance to unseen recommendations.
	const [ snapshotState, setSnapshotState ] = useState< {
		key: string | null;
		wasActive: boolean;
		session: VisitSession;
	} >( () => ( {
		key: userHistoryStorageKey,
		wasActive: isActive,
		session: getOrCreateVisitSession( queryClient, userHistoryStorageKey ),
	} ) );
	const [ sessionFollowToggledBlogs, setSessionFollowToggledBlogs ] = useState< Set< number > >(
		() => snapshotState.session.followToggledBlogs
	);
	if ( snapshotState.key !== userHistoryStorageKey || snapshotState.wasActive !== isActive ) {
		const shouldCheckSession =
			snapshotState.key !== userHistoryStorageKey || ( ! snapshotState.wasActive && isActive );
		const nextSession = shouldCheckSession
			? getOrCreateVisitSession( queryClient, userHistoryStorageKey )
			: snapshotState.session;
		setSnapshotState( {
			key: userHistoryStorageKey,
			wasActive: isActive,
			session: nextSession,
		} );
		if ( nextSession !== snapshotState.session ) {
			setSessionFollowToggledBlogs( nextSession.followToggledBlogs );
		}
	}
	const [ hasPendingUserHide, setHasPendingUserHide ] = useState< boolean >( () =>
		userHiddenStorageKey ? Boolean( readStorage< boolean >( userHiddenStorageKey, false ) ) : false
	);
	const [ hasLegacyLocalHide ] = useState< boolean >( () =>
		Boolean( readStorage< boolean >( HIDDEN_STORAGE_KEY, false ) )
	);
	const hasSavedHiddenRef = useRef( false );
	const { mutate: dismissRecommendedSite } = useDismissRecommendedSite();
	// Subscribe to the Reader's already-fetched subscriptions cache without triggering a new fetch.
	// Memoise off `data` rather than `subscriptions`, which allocates a new array each render.
	const { data: subscriptionsData } = useSiteSubscriptions( { enabled: false } );

	const isHidden =
		hiddenPreference !== null
			? Boolean( hiddenPreference )
			: hasPendingUserHide || hasLegacyLocalHide;

	useEffect( () => {
		if ( ! isLoggedIn || ! hasFetchedPreferences || ! userHiddenStorageKey ) {
			return;
		}
		if ( remoteHiddenPreference != null ) {
			if (
				hasPendingUserHide &&
				Boolean( remoteHiddenPreference ) === Boolean( hiddenPreference )
			) {
				removeStorage( userHiddenStorageKey );
				setHasPendingUserHide( false );
			}
			return;
		}
		if ( hasPendingUserHide && hiddenPreference === null && ! hasSavedHiddenRef.current ) {
			hasSavedHiddenRef.current = true;
			dispatch( savePreference( HIDDEN_PREFERENCE_KEY, true ) );
		}
	}, [
		dispatch,
		isLoggedIn,
		hasFetchedPreferences,
		userHiddenStorageKey,
		hasPendingUserHide,
		hiddenPreference,
		remoteHiddenPreference,
	] );

	// Only fetch with the flag on, when logged in (the endpoint is user-scoped),
	// after fresh preferences load, and while the module isn't hidden.
	const { data } = useQuery( {
		...readNewBlogsQuery(),
		enabled:
			isEnabled( 'reader/discover-new-blogs' ) && isLoggedIn && hasFetchedPreferences && ! isHidden,
	} );

	const dismissBlog = useCallback(
		( blogId: number ) => {
			setDismissedBlogs( ( prev ) => {
				const next = new Set( prev );
				next.add( blogId );
				writeStorage( DISMISSED_STORAGE_KEY, [ ...next ] );
				return next;
			} );
			// Same server-side "don't recommend this site again" the sidebar's
			// Recommended sites card uses. TODO(READ-542 layer 3): also record the
			// dismiss against the recs snapshot once the dismiss store exists.
			dismissRecommendedSite(
				{ siteId: blogId },
				{
					onSuccess: () => {
						dispatch(
							successNotice( translate( "We won't recommend this site to you again." ), {
								duration: 5000,
							} )
						);
					},
					onError: () => {
						dispatch(
							errorNotice( translate( 'Sorry, there was a problem dismissing that site.' ) )
						);
					},
				}
			);
		},
		[ dismissRecommendedSite, dispatch, translate ]
	);

	const hide = useCallback( () => {
		setHasPendingUserHide( true );
		if ( userHiddenStorageKey ) {
			writeStorage( userHiddenStorageKey, true );
		}
		if ( isLoggedIn ) {
			hasSavedHiddenRef.current = true;
			dispatch( savePreference( HIDDEN_PREFERENCE_KEY, true ) );
		}
	}, [ dispatch, isLoggedIn, userHiddenStorageKey ] );

	const markSeen = useCallback(
		( rec: Pick< ReadNewBlogsRec, 'blogId' | 'postId' > ) => {
			snapshotState.session.lastActiveAt = Date.now();
			if ( ! userHistoryStorageKey ) {
				return;
			}
			const key = getRecKey( rec );
			const current = readHistory( userHistoryStorageKey );
			if ( current.seen[ current.seen.length - 1 ] === key ) {
				return;
			}
			writeStorage( userHistoryStorageKey, {
				...current,
				seen: appendRecentKey( current.seen, key ),
			} );
		},
		[ snapshotState.session, userHistoryStorageKey ]
	);

	const markOpened = useCallback(
		( rec: Pick< ReadNewBlogsRec, 'blogId' | 'postId' > ) => {
			snapshotState.session.lastActiveAt = Date.now();
			if ( ! userHistoryStorageKey ) {
				return;
			}
			const key = getRecKey( rec );
			const current = readHistory( userHistoryStorageKey );
			if ( current.opened[ current.opened.length - 1 ] === key ) {
				return;
			}
			writeStorage( userHistoryStorageKey, {
				...current,
				opened: appendRecentKey( current.opened, key ),
			} );
		},
		[ snapshotState.session, userHistoryStorageKey ]
	);

	const markFollowToggled = useCallback(
		( blogId: number ) => {
			snapshotState.session.lastActiveAt = Date.now();
			if ( snapshotState.session.followToggledBlogs.has( blogId ) ) {
				return;
			}
			const next = new Set( snapshotState.session.followToggledBlogs );
			next.add( blogId );
			snapshotState.session.followToggledBlogs = next;
			setSessionFollowToggledBlogs( next );
		},
		[ snapshotState.session ]
	);

	const followedBlogs = useMemo( () => {
		const ids = new Set< number >();
		for ( const subscription of getSiteSubscriptionsFromData( subscriptionsData ) ) {
			if ( ! subscription.is_following || subscription.blog_ID == null ) {
				continue;
			}
			const blogId = Number( subscription.blog_ID );
			if ( Number.isFinite( blogId ) && blogId > 0 ) {
				ids.add( blogId );
			}
		}
		return ids;
	}, [ subscriptionsData ] );

	// One TrainTracks railcar per rec per snapshot (READ-543), minted once so
	// every render / interact for the same card shares an id. `fetch_position`
	// is the 1-based rank in the snapshot.
	const recsWithRailcars = useMemo(
		() =>
			( data?.recs ?? [] ).map( ( rec, index ) => ( {
				...rec,
				railcar: buildRailcar( rec, index + 1 ),
			} ) ),
		[ data ]
	);

	// Gate on `hasFetchedPreferences` as well as `isHidden` so persisted query
	// cache data cannot flash before fresh account preferences load.
	const recs = useMemo( () => {
		if ( ! hasFetchedPreferences || isHidden ) {
			return [];
		}
		const openedSet = new Set( snapshotState.session.history.opened );
		const seenRank = new Map< string, number >();
		snapshotState.session.history.seen.forEach( ( key, index ) => {
			seenRank.set( key, index );
		} );

		const unseen: NewBlogRec[] = [];
		const seen: NewBlogRec[] = [];
		for ( const rec of recsWithRailcars ) {
			if ( dismissedBlogs.has( rec.blogId ) ) {
				continue;
			}
			if ( followedBlogs.has( rec.blogId ) && ! sessionFollowToggledBlogs.has( rec.blogId ) ) {
				continue;
			}
			const key = getRecKey( rec );
			if ( openedSet.has( key ) ) {
				continue;
			}
			if ( seenRank.has( key ) ) {
				seen.push( rec );
			} else {
				unseen.push( rec );
			}
		}

		seen.sort(
			( a, b ) => ( seenRank.get( getRecKey( a ) ) ?? 0 ) - ( seenRank.get( getRecKey( b ) ) ?? 0 )
		);
		return [ ...unseen, ...seen ];
	}, [
		hasFetchedPreferences,
		isHidden,
		recsWithRailcars,
		dismissedBlogs,
		followedBlogs,
		sessionFollowToggledBlogs,
		snapshotState.session.history,
	] );

	return { recs, isHidden, dismissBlog, hide, markSeen, markOpened, markFollowToggled };
}
