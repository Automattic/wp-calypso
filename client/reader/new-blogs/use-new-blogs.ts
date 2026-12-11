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
 * and cached in localStorage on this browser.
 *
 * See client/reader/new-blogs/README.md.
 */
import { readNewBlogsQuery } from '@automattic/api-queries';
import { isEnabled } from '@automattic/calypso-config';
import { useQuery } from '@tanstack/react-query';
import { useTranslate } from 'i18n-calypso';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useDismissRecommendedSite } from 'calypso/reader/data/recommended-sites';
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

const HIDDEN_PREFERENCE_KEY = 'reader-discover-new-blogs-hidden';
const DISMISSED_STORAGE_KEY = 'reader-new-blogs-dismissed-v1';
const HIDDEN_STORAGE_KEY = 'reader-new-blogs-hidden-v1';

function getUserHiddenStorageKey( userId: number | null ): string | null {
	return userId ? `${ HIDDEN_STORAGE_KEY }:${ userId }` : null;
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

export interface UseNewBlogsResult {
	/**
	 * Recommendations to render, best-first, minus dismissed blogs. Empty means
	 * loading, cold-start, or everything dismissed: the caller renders nothing.
	 */
	recs: NewBlogRec[];
	/** True when the user hid the whole module. */
	isHidden: boolean;
	/** "Not interested": hide every rec from this blog, now and on reload. */
	dismissBlog: ( blogId: number ) => void;
	/** Hide the whole module. */
	hide: () => void;
}

export function useNewBlogs(): UseNewBlogsResult {
	const translate = useTranslate();
	const dispatch = useDispatch();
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
	const userHiddenStorageKey = getUserHiddenStorageKey( currentUserId );
	const [ dismissedBlogs, setDismissedBlogs ] = useState< Set< number > >(
		() => new Set( readStorage< number[] >( DISMISSED_STORAGE_KEY, [] ) )
	);
	const [ hasPendingUserHide, setHasPendingUserHide ] = useState< boolean >( () =>
		userHiddenStorageKey ? Boolean( readStorage< boolean >( userHiddenStorageKey, false ) ) : false
	);
	const [ hasLegacyLocalHide ] = useState< boolean >( () =>
		Boolean( readStorage< boolean >( HIDDEN_STORAGE_KEY, false ) )
	);
	const hasSavedHiddenRef = useRef( false );
	const { mutate: dismissRecommendedSite } = useDismissRecommendedSite();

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
	const recs = useMemo(
		() =>
			! hasFetchedPreferences || isHidden
				? []
				: recsWithRailcars.filter( ( rec ) => ! dismissedBlogs.has( rec.blogId ) ),
		[ hasFetchedPreferences, isHidden, recsWithRailcars, dismissedBlogs ]
	);

	return { recs, isHidden, dismissBlog, hide };
}
