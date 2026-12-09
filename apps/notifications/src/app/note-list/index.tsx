import {
	__experimentalVStack as VStack,
	__experimentalText as Text,
	ExternalLink,
	Spinner,
} from '@wordpress/components';
import { DataViews, filterSortAndPaginate } from '@wordpress/dataviews';
import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useSelector } from 'react-redux';
import getAllNotes from '../../panel/state/selectors/get-all-notes';
import getFilteredLoading from '../../panel/state/selectors/get-filtered-loading';
import getFilteredNoteIds from '../../panel/state/selectors/get-filtered-note-ids';
import getHiddenNoteIds from '../../panel/state/selectors/get-hidden-note-ids';
import getIsLoading from '../../panel/state/selectors/get-is-loading';
import hasLoadFailed from '../../panel/state/selectors/has-load-failed';
import { getFilters } from '../../panel/templates/filters';
import { useAppContext } from '../context';
import { getLocalNoteOpenHandler, useLocalNotes } from '../local-notes';
import { getFields, SelectedNoteIdContext } from './dataviews';
import { useNoteListFocusOnNoteClose, useNoteListNavigationKeyboardShortcuts } from './hooks';
import LoadError from './load-error';
import type { FilterName, Note } from '../types';
import type { View } from '@wordpress/dataviews';

import './style.scss';

const DEFAULT_LAYOUTS = {
	table: {},
	list: {},
};

// Stable empty selection: DataViews' selection styling is left unused (the open
// note is highlighted via our own `is-active` marker), so this never changes.
const NO_SELECTION: string[] = [];

// DataViews 14 only loads more in response to scroll events, so the list must
// hold enough notes to overflow the panel and produce a scrollbar. The REST
// client may fetch smaller network pages (`increment_limit`); the effect below
// keeps loading until each scroll request has added this many notes.
const NOTES_PER_PAGE = 20;

type NoteListProps = {
	filterName: FilterName;
	selectedNoteId: string | undefined;
	setSelectedNoteId: ( noteId: string | undefined ) => void;
	openNoteOnArrowKeys?: boolean;
};

const ARROW_KEYS = [ 'ArrowUp', 'ArrowDown' ];

/**
 * Returns the tab's notes with the open note kept at its chronological position.
 *
 * Opening a note marks it read, so it would otherwise leave Unread while still open beside the list.
 */
function keepSelectedNote(
	notes: Note[],
	allNotes: Note[],
	selectedNoteId: string | undefined
): Note[] {
	const isSelected = ( note: Note ) => String( note.id ) === selectedNoteId;
	const selectedIndex = allNotes.findIndex( isSelected );
	if ( selectedIndex < 0 || notes.some( isSelected ) ) {
		return notes;
	}

	const olderNoteIds = new Set( allNotes.slice( selectedIndex + 1 ).map( ( note ) => note.id ) );
	const firstOlderIndex = notes.findIndex( ( note ) => olderNoteIds.has( note.id ) );
	const insertAt = firstOlderIndex < 0 ? notes.length : firstOlderIndex;

	return [ ...notes.slice( 0, insertAt ), allNotes[ selectedIndex ], ...notes.slice( insertAt ) ];
}

const NoteList = ( {
	filterName,
	selectedNoteId,
	setSelectedNoteId,
	openNoteOnArrowKeys = false,
}: NoteListProps ) => {
	const filter = getFilters()[ filterName ];
	// A host's local tab lists notes the host supplies, so it behaves like All: no server list.
	const isLocalFilter = !! ( filter as { isLocal?: boolean } ).isLocal;
	const isAllTab = filterName === 'all' || isLocalFilter;
	const storeNotes = useSelector( ( state ) => getAllNotes( state ) || [] ) as Note[];
	const localNotes = useLocalNotes();
	const allNotes = useMemo( () => [ ...localNotes, ...storeNotes ], [ localNotes, storeNotes ] );
	// This tab's cached id list, keyed by tab name, or undefined until its first
	// fetch. A tab never reads the previous tab's list.
	const cachedNoteIds = useSelector( ( state ) => getFilteredNoteIds( state, filterName ) ) as
		number[] | undefined;
	const hiddenNoteIds = useSelector( ( state ) => getHiddenNoteIds( state ) );
	const isLoading = useSelector( ( state ) => getIsLoading( state ) );
	const filteredLoading = useSelector( ( state ) => getFilteredLoading( state ) );
	const loadFailed = useSelector( ( state ) => hasLoadFailed( state, filterName ) );
	const { client, isViewSettingsEnabled } = useAppContext();

	// Everything the render needs that depends on which tab is active, derived in
	// one place so the All-vs-filtered split lives here and nowhere else.
	const tab = useMemo( () => {
		const { filter: matches } = getFilters()[ filterName ];

		// The All tab renders the whole store; a filtered tab renders the server's
		// id list for its filter. `matches` still runs on top so an in-app change
		// (e.g. reading a note on Unread) drops it out before a refetch.
		const notesById = new Map( allNotes.map( ( note ) => [ note.id, note ] ) );
		const source = isAllTab
			? allNotes
			: ( cachedNoteIds ?? [] )
					.map( ( id ) => notesById.get( id ) )
					.filter( ( note ): note is Note => !! note );
		const notes = source.filter( ( note ) => matches( note ) );

		// Loading scoped to this tab, so another tab's fetch (or the background
		// poll) can't show a loader over this one's cached notes. A filtered tab
		// loads only while its own fetch is in flight; the All tab uses the shared
		// flag, but not while a filtered fetch owns it.
		const loading = isAllTab ? isLoading && ! filteredLoading : filteredLoading === filterName;

		// Whether this tab's first load has settled — the All tab once its fetch is
		// done, a filtered tab once its cached list exists (even empty).
		const hasInitiallyLoaded = isAllTab ? ! loading : cachedNoteIds !== undefined;

		return { notes, isLoading: loading, hasInitiallyLoaded, hasLoadFailed: loadFailed };
	}, [ isAllTab, allNotes, cachedNoteIds, isLoading, filteredLoading, filterName, loadFailed ] );

	const notes = keepSelectedNote( tab.notes, allNotes, selectedNoteId );

	// Filter out hidden notes, i.e. notes that have been just marked as spam or moved to the trash.
	const visibleNotes = notes.filter( ( note ) => hiddenNoteIds[ note.id ] !== true );

	// DataViews binds its infinite-scroll listener once, on mount, and only after it
	// first renders as not-loading (with its scroll container present). So mount it
	// only once this tab's first load has settled, and pass it isLoading={false}
	// from then on. A cached tab is already settled, so switching back mounts it
	// immediately, with its rows.
	const hasInitiallyLoadedRef = useRef( false );
	if ( tab.hasInitiallyLoaded ) {
		hasInitiallyLoadedRef.current = true;
	}

	// Drive the client's active tab; it refetches (or shows the cached list) on change.
	useEffect( () => {
		client?.setFilter( isLocalFilter ? 'all' : filterName );
	}, [ client, filterName, isLocalFilter ] );

	const isModifierClickRef = useRef( false );
	const isArrowKeyNavigationRef = useRef( false );

	const openFocusedNote = ( event: React.FocusEvent< HTMLDivElement > ) => {
		if ( ! openNoteOnArrowKeys || ! isArrowKeyNavigationRef.current ) {
			return;
		}
		isArrowKeyNavigationRef.current = false;
		const noteId = event.target.id.match( /-(\d+)-item-wrapper$/ )?.[ 1 ];
		if ( noteId && noteId !== selectedNoteId ) {
			setSelectedNoteId( noteId );
		}
	};

	const onChangeSelection = ( selection: string[] ) => {
		const noteId = selection[ 0 ];

		if ( isModifierClickRef.current ) {
			isModifierClickRef.current = false;
			const note = visibleNotes.find( ( { id } ) => id.toString() === noteId );
			if ( note ) {
				window.open( note.url, '_blank', 'noopener,noreferrer' );
			}
			return;
		}

		// A note the host supplied decides for itself what opening it does.
		const chosen = visibleNotes.find( ( { id } ) => id.toString() === noteId );
		const openLocal = chosen && getLocalNoteOpenHandler( chosen.type );
		if ( chosen && openLocal ) {
			openLocal( chosen );
			return;
		}

		// Toggle off when selecting the same note.
		setSelectedNoteId( noteId !== selectedNoteId ? noteId : undefined );
	};

	const [ initialView, setView ] = useState< View >( {
		type: 'list',
		titleField: 'title',
		descriptionField: 'description',
		mediaField: 'icon',
		fields: [],
		page: 1,
		infiniteScrollEnabled: true,
		startPosition: 1,
		// Group notes into time sections ("Today", "Yesterday", …). `direction` is
		// required by the type but inert, since `timeGroup` opts out of sorting.
		groupBy: { field: 'timeGroup', direction: 'asc', showLabel: false },
	} );

	const [ targetNoteCount, setTargetNoteCount ] = useState( NOTES_PER_PAGE );

	const view = {
		...initialView,
		startPosition: 1,
		perPage: visibleNotes.length || NOTES_PER_PAGE,
	};

	// Field identities must stay stable or DataViews remounts every cell per re-render.
	const layoutStyle = isViewSettingsEnabled ? 'simplified' : 'detailed';
	const fields = useMemo( () => getFields( layoutStyle ), [ layoutStyle ] );

	const { data, paginationInfo } = filterSortAndPaginate( visibleNotes, view, fields );

	// `filterSortAndPaginate` reports `totalItems` as the count of notes loaded
	// so far. DataViews asks for more (advancing `startPosition`) only while
	// `totalItems` exceeds its rendered rows, every loaded note here, by at least
	// two. So while the REST client still has notes left to fetch, report two
	// extra: DataViews then asks for the first unloaded note.
	// Pass the rendered tab: the client's own `filterName` lags a render behind
	// a switch, which would answer for the previous tab and stall scroll.
	const hasMoreNotes = ( ! isLocalFilter && client?.hasMoreNotes( filterName ) ) ?? false;
	const effectivePaginationInfo = hasMoreNotes
		? { ...paginationInfo, totalItems: paginationInfo.totalItems + 2 }
		: paginationInfo;

	const infiniteScrollHandler = useCallback( () => {
		if ( ! isLoading ) {
			client?.loadMore();
		}
	}, [ client, isLoading ] );

	// Fetch pages until `targetNoteCount` is loaded (a network page can be smaller), so a
	// short list still overflows the panel and gets a scrollbar to drive more.
	// Depend on `cachedNoteIds` by reference, not length: a same-length refresh must
	// still re-run this to retry a `loadMore` the client's in-flight lock had
	// blocked — else a switch back to a short cached tab strands it with no scrollbar.
	useEffect( () => {
		if ( targetNoteCount >= visibleNotes.length && ! isLoading && hasMoreNotes ) {
			infiniteScrollHandler();
		}
	}, [
		targetNoteCount,
		visibleNotes.length,
		cachedNoteIds,
		isLoading,
		hasMoreNotes,
		infiniteScrollHandler,
	] );

	// DataViews asks for more by advancing `startPosition`; raise the count the effect
	// above loads towards.
	const handleChangeView = useCallback( ( nextView: View ) => {
		const requestedStartPosition = nextView.startPosition ?? 1;
		if ( requestedStartPosition > 1 ) {
			setTargetNoteCount( requestedStartPosition - 1 + NOTES_PER_PAGE );
		}
		setView( nextView );
	}, [] );

	const noteListRef = useRef< HTMLObjectElement >( null );

	useNoteListFocusOnNoteClose( { noteListRef, notes, selectedNoteId } );
	useNoteListNavigationKeyboardShortcuts( {
		noteListRef,
		visibleNotes,
		selectedNoteId,
		setSelectedNoteId,
	} );

	// "Try again" goes away once the tab loads, which would drop its focus.
	const retryHadFocusRef = useRef( false );
	useEffect( () => {
		if ( ! retryHadFocusRef.current || tab.hasLoadFailed ) {
			return;
		}
		retryHadFocusRef.current = false;
		const { activeElement, body } = document;
		if ( activeElement && activeElement !== body ) {
			return;
		}
		const list = noteListRef.current;
		const target =
			list?.querySelector< HTMLElement >( '.dataviews-view-list__item' ) ??
			list?.closest< HTMLElement >( '[role="tabpanel"]' );
		target?.focus();
	}, [ tab.hasLoadFailed ] );

	// Spinner instead of an empty message while the view may still be filling: more
	// notes to page, this tab's fetch in flight, or a tab never fetched yet (no
	// cached list).
	const showEmptyLoader =
		hasMoreNotes || ( ! isAllTab && ( cachedNoteIds === undefined || tab.isLoading ) );

	// `groupBy` forces DataViews' list layout off its infinite-scroll path, which
	// is the only path that renders its built-in load-more spinner — so we render
	// our own at the foot of the list, while a fetch is in flight. An empty list
	// uses the `empty` slot above instead.
	const showLoadMore = hasMoreNotes && visibleNotes.length > 0 && tab.isLoading;

	// Full-panel spinner until this tab's first load settles; after that DataViews
	// is mounted and in-flight loading shows in the `empty` slot or the foot. If the
	// first load failed, an error with "Try again" takes the spinner's place, even
	// over notes other tabs have loaded, since those aren't this tab's list.
	if ( tab.hasLoadFailed || ! hasInitiallyLoadedRef.current ) {
		return (
			<div ref={ noteListRef } className="wpnc__note-list">
				{ tab.hasLoadFailed ? (
					<LoadError
						isRetrying={ tab.isLoading }
						onRetry={ () => {
							retryHadFocusRef.current = true;
							client?.retryLoad( filterName );
						} }
					/>
				) : (
					<VStack alignment="center" style={ { padding: '40px 0' } }>
						<Spinner />
					</VStack>
				) }
			</div>
		);
	}

	return (
		<div
			ref={ noteListRef }
			className="wpnc__note-list"
			onClickCapture={ ( event ) => {
				isModifierClickRef.current = event.metaKey || event.ctrlKey || event.shiftKey;
			} }
			onKeyDownCapture={ ( event ) => {
				isArrowKeyNavigationRef.current = ARROW_KEYS.includes( event.key );
			} }
			// An arrow key that cannot move focus, like Up on the first row, must not
			// make a later focus open a note.
			onKeyUpCapture={ () => {
				isArrowKeyNavigationRef.current = false;
			} }
			onPointerDownCapture={ () => {
				isArrowKeyNavigationRef.current = false;
			} }
			onFocus={ openFocusedNote }
		>
			<SelectedNoteIdContext.Provider value={ selectedNoteId }>
				<DataViews< Note >
					data={ data }
					fields={ fields }
					view={ view }
					// We drive all loading UI ourselves (full-panel spinner before mount,
					// the `empty` slot and our load-more spinner after), and never want
					// DataViews to hide the cached rows it just mounted with.
					isLoading={ false }
					defaultLayouts={ DEFAULT_LAYOUTS }
					paginationInfo={ effectivePaginationInfo }
					empty={
						// Spinner while still filling; the real message once settled.
						showEmptyLoader ? (
							<VStack alignment="center" style={ { padding: '40px 0' } }>
								<Spinner />
							</VStack>
						) : (
							<VStack alignment="center">
								<Text size={ 15 } weight={ 500 }>
									{ filter.emptyMessage }
								</Text>
								<ExternalLink href={ filter.emptyLink }>{ filter.emptyLinkMessage }</ExternalLink>
							</VStack>
						)
					}
					getItemId={ ( item ) => item.id.toString() }
					// Keep selection empty so DataViews applies none of its own selected-row
					// styling; the open note is highlighted via our `is-active` marker
					// instead. `onChangeSelection` is still the list layout's only row-click
					// hook, so it stays — it's what opens the note.
					selection={ NO_SELECTION }
					onChangeView={ handleChangeView }
					onChangeSelection={ onChangeSelection }
				>
					<DataViews.Layout />
					{ showLoadMore && (
						// DataViews suppresses its own load-more spinner when notes are
						// grouped, so this stands in for it, pinned below the list rows.
						<VStack alignment="center" style={ { flexShrink: 0, padding: '12px 0' } }>
							<Spinner />
						</VStack>
					) }
				</DataViews>
			</SelectedNoteIdContext.Provider>
		</div>
	);
};

export default NoteList;
