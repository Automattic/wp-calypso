import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useDispatch, useSelector } from 'calypso/state';
import { getCurrentUserId } from 'calypso/state/current-user/selectors';
import { fetchPreferences, savePreference } from 'calypso/state/preferences/actions';
import {
	getAllRemotePreferences,
	getPreference,
	isFetchingPreferences,
	preferencesLastFetchedTimestamp,
	preferencesLastSaveError,
} from 'calypso/state/preferences/selectors';

export const HIDDEN_SECTIONS_PREFERENCE_KEY = 'reader-sidebar-hidden-sections';
const HIDDEN_SECTIONS_STORAGE_KEY = 'reader-sidebar-hidden-sections-v1';

export const HIDEABLE_SIDEBAR_SECTIONS = [ 'social', 'lists', 'tags' ] as const;
export type HideableSidebarSection = ( typeof HIDEABLE_SIDEBAR_SECTIONS )[ number ];

const HIDEABLE_SECTION_SET = new Set< string >( HIDEABLE_SIDEBAR_SECTIONS );

export function normalizeHiddenSections( value: unknown ): HideableSidebarSection[] {
	if ( ! Array.isArray( value ) ) {
		return [];
	}

	const valid = new Set< HideableSidebarSection >();
	for ( const item of value ) {
		if ( typeof item === 'string' && HIDEABLE_SECTION_SET.has( item ) ) {
			valid.add( item as HideableSidebarSection );
		}
	}

	return HIDEABLE_SIDEBAR_SECTIONS.filter( ( section ) => valid.has( section ) );
}

function areSectionListsEqual(
	a: readonly HideableSidebarSection[],
	b: readonly HideableSidebarSection[]
): boolean {
	return a.length === b.length && a.every( ( value, index ) => value === b[ index ] );
}

function getUserStorageKey( userId: number | null ): string | null {
	return userId ? `${ HIDDEN_SECTIONS_STORAGE_KEY }:${ userId }` : null;
}

function readPendingStorage( key: string | null ): HideableSidebarSection[] | null {
	if ( ! key || typeof window === 'undefined' ) {
		return null;
	}
	try {
		const raw = window.localStorage.getItem( key );
		if ( raw === null ) {
			return null;
		}
		const parsed = JSON.parse( raw );
		if ( ! Array.isArray( parsed ) ) {
			return null;
		}
		return normalizeHiddenSections( parsed );
	} catch {
		return null;
	}
}

function writePendingStorage( key: string, value: HideableSidebarSection[] ): void {
	if ( typeof window === 'undefined' ) {
		return;
	}
	try {
		window.localStorage.setItem( key, JSON.stringify( value ) );
	} catch {
		// Storage disabled or full; remote preference still saves.
	}
}

function removePendingStorage( key: string ): void {
	if ( typeof window === 'undefined' ) {
		return;
	}
	try {
		window.localStorage.removeItem( key );
	} catch {
		// Storage disabled.
	}
}

export interface UseHiddenSidebarSectionsResult {
	hiddenSections: HideableSidebarSection[];
	isReady: boolean;
	setSectionHidden: ( section: HideableSidebarSection, hidden: boolean ) => void;
}

export function useHiddenSidebarSections(): UseHiddenSidebarSectionsResult {
	const dispatch = useDispatch();
	const currentUserId = useSelector( getCurrentUserId );
	const isLoggedIn = currentUserId !== null;
	const isFetching = useSelector( isFetchingPreferences );
	// `preferences.remoteValues` is persisted to IndexedDB across page loads, so
	// check the non-persisted fetch timestamp to wait for fresh server values.
	const hasFetchedPreferences = Boolean( useSelector( preferencesLastFetchedTimestamp ) );
	const lastSaveError = useSelector( preferencesLastSaveError );
	const preferenceValue = useSelector( ( state ) =>
		getPreference( state, HIDDEN_SECTIONS_PREFERENCE_KEY )
	);
	const remotePreferenceValue = useSelector( ( state ) => {
		const remotePreferences = getAllRemotePreferences( state ) as Record< string, unknown > | null;
		return remotePreferences?.[ HIDDEN_SECTIONS_PREFERENCE_KEY ];
	} );

	const userStorageKey = getUserStorageKey( currentUserId );
	const [ pendingLocalHidden, setPendingLocalHidden ] = useState< HideableSidebarSection[] | null >(
		() => readPendingStorage( userStorageKey )
	);
	const [ loggedOutHidden, setLoggedOutHidden ] = useState< HideableSidebarSection[] >( [] );
	const [ hasFetchFailed, setHasFetchFailed ] = useState( false );
	const [ isDrainActive, setIsDrainActive ] = useState( false );

	const wasFetchingRef = useRef( isFetching );
	const hasRequestedFetchRef = useRef( false );
	const hasSavedInSessionRef = useRef( false );
	const inFlightRef = useRef( false );
	const queuedValueRef = useRef< HideableSidebarSection[] | null >( null );
	const hasRetriedPendingRef = useRef( false );
	const userIdRef = useRef( currentUserId );
	const prevStorageKeyRef = useRef( userStorageKey );

	userIdRef.current = currentUserId;

	useEffect( () => {
		if ( prevStorageKeyRef.current !== userStorageKey ) {
			prevStorageKeyRef.current = userStorageKey;
			setPendingLocalHidden( readPendingStorage( userStorageKey ) );
			setHasFetchFailed( false );
			queuedValueRef.current = null;
			hasRequestedFetchRef.current = false;
			hasSavedInSessionRef.current = false;
			hasRetriedPendingRef.current = false;
		}
	}, [ userStorageKey ] );

	// If Layout's initial QueryPreferences fetch already failed before this
	// sidebar mounted (or remounted on a later visit), request preferences once
	// so `isReady` cannot stay stuck false. Skip when a fetch was already
	// observed in flight during this mount.
	useEffect( () => {
		if (
			isLoggedIn &&
			! hasFetchedPreferences &&
			! isFetching &&
			! wasFetchingRef.current &&
			! hasFetchFailed &&
			! hasRequestedFetchRef.current
		) {
			hasRequestedFetchRef.current = true;
			dispatch( fetchPreferences() );
		}
	}, [ dispatch, isLoggedIn, hasFetchedPreferences, isFetching, hasFetchFailed ] );

	useEffect( () => {
		if ( isFetching ) {
			wasFetchingRef.current = true;
			return;
		}
		if ( hasFetchedPreferences ) {
			setHasFetchFailed( false );
		} else if ( wasFetchingRef.current ) {
			setHasFetchFailed( true );
		}
		wasFetchingRef.current = false;
	}, [ isFetching, hasFetchedPreferences ] );

	const drainSaves = useCallback(
		( value: HideableSidebarSection[], expectedUserId: number ) => {
			inFlightRef.current = true;
			setIsDrainActive( true );
			Promise.resolve(
				dispatch( savePreference( HIDDEN_SECTIONS_PREFERENCE_KEY, value ) )
			).finally( () => {
				const queued = queuedValueRef.current;
				queuedValueRef.current = null;
				if ( queued !== null && userIdRef.current === expectedUserId ) {
					drainSaves( queued, expectedUserId );
					return;
				}
				inFlightRef.current = false;
				setIsDrainActive( false );
			} );
		},
		[ dispatch ]
	);

	const enqueueSave = useCallback(
		( value: HideableSidebarSection[], expectedUserId: number ) => {
			if ( inFlightRef.current ) {
				queuedValueRef.current = value;
				return;
			}
			drainSaves( value, expectedUserId );
		},
		[ drainSaves ]
	);

	useEffect( () => {
		if ( ! isLoggedIn || ! userStorageKey || pendingLocalHidden === null || isDrainActive ) {
			return;
		}

		const normalizedRemote = normalizeHiddenSections( remotePreferenceValue );
		const canConfirmRemoteMatch =
			hasFetchedPreferences ||
			( hasSavedInSessionRef.current && ! lastSaveError && remotePreferenceValue !== undefined );

		if ( canConfirmRemoteMatch && areSectionListsEqual( normalizedRemote, pendingLocalHidden ) ) {
			removePendingStorage( userStorageKey );
			setPendingLocalHidden( null );
			return;
		}

		if ( hasFetchedPreferences && ! hasRetriedPendingRef.current ) {
			hasRetriedPendingRef.current = true;
			hasSavedInSessionRef.current = true;
			enqueueSave( pendingLocalHidden, currentUserId );
		}
	}, [
		isLoggedIn,
		hasFetchedPreferences,
		userStorageKey,
		pendingLocalHidden,
		isDrainActive,
		lastSaveError,
		remotePreferenceValue,
		enqueueSave,
		currentUserId,
	] );

	const normalizedPreference = useMemo(
		() => normalizeHiddenSections( preferenceValue ),
		[ preferenceValue ]
	);

	const hiddenSections = useMemo( () => {
		if ( ! isLoggedIn ) {
			return loggedOutHidden;
		}
		if ( pendingLocalHidden !== null ) {
			return pendingLocalHidden;
		}
		return normalizedPreference;
	}, [ isLoggedIn, loggedOutHidden, pendingLocalHidden, normalizedPreference ] );

	const hiddenSectionsRef = useRef( hiddenSections );
	hiddenSectionsRef.current = hiddenSections;

	const isReady = ! isLoggedIn || hasFetchedPreferences || hasFetchFailed;

	const setSectionHidden = useCallback(
		( section: HideableSidebarSection, hidden: boolean ) => {
			const current = hiddenSectionsRef.current;
			const next = hidden
				? normalizeHiddenSections( [ ...current, section ] )
				: current.filter( ( item ) => item !== section );

			if ( areSectionListsEqual( current, next ) ) {
				return;
			}

			hiddenSectionsRef.current = next;

			if ( ! isLoggedIn || currentUserId === null ) {
				setLoggedOutHidden( next );
				return;
			}

			setPendingLocalHidden( next );
			if ( userStorageKey ) {
				writePendingStorage( userStorageKey, next );
			}
			hasRetriedPendingRef.current = true;
			hasSavedInSessionRef.current = true;
			enqueueSave( next, currentUserId );
		},
		[ isLoggedIn, currentUserId, userStorageKey, enqueueSave ]
	);

	return {
		hiddenSections,
		isReady,
		setSectionHidden,
	};
}
