import { useEffect, useRef } from 'react';
import { useSelector } from 'react-redux';
import { isTyping, modifierKeyIsActive } from '../../panel/helpers/input';
import getHiddenNoteIds from '../../panel/state/selectors/get-hidden-note-ids';
import getKeyboardShortcutsEnabled from '../../panel/state/selectors/get-keyboard-shortcuts-enabled';
import { useAppContext } from '../context';
import type { Note } from '../types';

import './style.scss';

function getNoteRow(
	noteListRef: React.RefObject< HTMLObjectElement | null >,
	noteId?: Note[ 'id' ] | string
) {
	return noteListRef.current?.querySelector< HTMLElement >(
		`.dataviews-view-list__item[id$="-${ noteId }-item-wrapper"]`
	);
}

function focusToNote( noteListRef: React.RefObject< HTMLObjectElement | null >, note?: Note ) {
	getNoteRow( noteListRef, note?.id )?.focus();
}

/**
 * Returns the given note, or the nearest one around it in `notes` that is still listed.
 */
function findNoteToFocus(
	notes: Note[],
	noteId: Note[ 'id' ],
	isListed: ( note: Note ) => boolean
): Note | undefined {
	const noteIndex = notes.findIndex( ( note ) => note.id === noteId );
	if ( noteIndex < 0 ) {
		return undefined;
	}

	if ( isListed( notes[ noteIndex ] ) ) {
		return notes[ noteIndex ];
	}

	// Find the nearest listed note forwards.
	for ( let i = noteIndex + 1; i < notes.length; i++ ) {
		if ( isListed( notes[ i ] ) ) {
			return notes[ i ];
		}
	}

	// Find the nearest listed note backwards.
	for ( let i = noteIndex - 1; i >= 0; i-- ) {
		if ( isListed( notes[ i ] ) ) {
			return notes[ i ];
		}
	}

	return undefined;
}

/**
 * Moves focus back to the closed note's row when a note closes while focus is in the detail pane.
 * When the row has left the list, such as a note moved to the trash or one read on the Unread tab,
 * focus goes to the nearest row still listed, or to the tab's panel when none is.
 */
export function useNoteListFocusOnNoteClose( {
	noteListRef,
	notes,
	selectedNoteId,
}: {
	noteListRef: React.RefObject< HTMLObjectElement | null >;
	notes: Note[];
	selectedNoteId: string | undefined;
} ) {
	const hiddenNoteIds = useSelector( getHiddenNoteIds );
	const previousNoteIdRef = useRef( selectedNoteId );
	// The list as it was while the note was open, which still holds a row that closing removed.
	const previousNotesRef = useRef( notes );

	useEffect( () => {
		const previousNoteId = previousNoteIdRef.current;
		const previousNotes = previousNotesRef.current;
		previousNoteIdRef.current = selectedNoteId;
		// Keep the last list that held the open note, in case a refresh drops it before it closes.
		if (
			selectedNoteId === undefined ||
			notes.some( ( note ) => String( note.id ) === selectedNoteId )
		) {
			previousNotesRef.current = notes;
		}
		if ( previousNoteId === undefined || selectedNoteId !== undefined ) {
			return;
		}

		const { activeElement } = document;
		if ( activeElement !== document.body && ! activeElement?.closest( '.wpnc-app__detail-pane' ) ) {
			return;
		}

		const closedNoteId = Number( previousNoteId );
		const listedNoteIds = new Set(
			notes.filter( ( note ) => hiddenNoteIds[ note.id ] !== true ).map( ( note ) => note.id )
		);
		const wasListed = previousNotes.some( ( note ) => note.id === closedNoteId );
		const noteToFocus = findNoteToFocus(
			wasListed ? previousNotes : notes,
			closedNoteId,
			( note ) => listedNoteIds.has( note.id )
		);
		const row = getNoteRow( noteListRef, noteToFocus?.id );
		if ( ! row ) {
			noteListRef.current?.closest< HTMLElement >( '[role="tabpanel"]' )?.focus();
			return;
		}

		row.focus( { preventScroll: true } );
		// The row may be out of view, after moving to later notes from the open one.
		row.scrollIntoView?.( { block: 'nearest' } );
	}, [ selectedNoteId, noteListRef, notes, hiddenNoteIds ] );
}

export function useNoteListNavigationKeyboardShortcuts( {
	noteListRef,
	visibleNotes,
	selectedNoteId,
	setSelectedNoteId,
}: {
	noteListRef: React.RefObject< HTMLObjectElement | null >;
	visibleNotes: Note[];
	selectedNoteId: string | undefined;
	setSelectedNoteId: ( noteId: string | undefined ) => void;
} ) {
	const { hasNavigationShortcuts } = useAppContext();
	const areKeyboardShortcutsEnabled =
		useSelector( getKeyboardShortcutsEnabled ) && hasNavigationShortcuts;

	useEffect( () => {
		const stopEvent = ( event: KeyboardEvent ) => {
			event.stopPropagation();
			event.preventDefault();
		};

		const handleKeyDown = ( event: KeyboardEvent ) => {
			if ( ! areKeyboardShortcutsEnabled ) {
				return;
			}
			if ( modifierKeyIsActive( event ) || isTyping( event ) ) {
				return;
			}

			if ( event.key === 'ArrowDown' ) {
				const hasFocus = noteListRef.current?.contains( document.activeElement );
				if ( ! hasFocus ) {
					stopEvent( event );
					focusToNote( noteListRef, visibleNotes[ 0 ] );
				}
			}

			if ( event.key === 'ArrowLeft' && selectedNoteId === undefined ) {
				const focusedNote = visibleNotes.find(
					( note ) => getNoteRow( noteListRef, note.id ) === document.activeElement
				);
				if ( focusedNote ) {
					stopEvent( event );
					setSelectedNoteId( String( focusedNote.id ) );
				}
			}
		};

		window.addEventListener( 'keydown', handleKeyDown, false );
		return () => {
			window.removeEventListener( 'keydown', handleKeyDown, false );
		};
	}, [ areKeyboardShortcutsEnabled, visibleNotes, selectedNoteId ] ); // eslint-disable-line react-hooks/exhaustive-deps
}
