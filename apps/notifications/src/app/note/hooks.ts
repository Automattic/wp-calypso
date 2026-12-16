import { useEffect } from 'react';
import { isTyping, modifierKeyIsActive } from '../../panel/helpers/input';
import getAllNotes from '../../panel/state/selectors/get-all-notes';
import getHiddenNoteIds from '../../panel/state/selectors/get-hidden-note-ids';
import getIsLoading from '../../panel/state/selectors/get-is-loading';
import getIsNoteRead from '../../panel/state/selectors/get-is-note-read';
import { getFilters } from '../../shared/filters';
import { useAppContext } from '../context';
import { useInboxQuery } from '../use-inbox-query';
import type { FilterName, Note } from '../types';

export type NoteNavigation = {
	goToPreviousNote: () => void;
	goToNextNote: () => void;
	hasPreviousNote: boolean;
	hasNextNote: boolean;
};

export function useNoteNavigation( {
	filterName,
	selectedNoteId,
	setSelectedNoteId,
}: {
	filterName: FilterName;
	selectedNoteId: string | undefined;
	setSelectedNoteId: ( noteId: string | undefined ) => void;
} ): NoteNavigation {
	const { client, features, keyboardShortcutsEnabled } = useAppContext();
	const areKeyboardShortcutsEnabled = keyboardShortcutsEnabled && features.navigationShortcuts;
	const inbox = useInboxQuery( ( state ) => state );
	const isLoading = getIsLoading( inbox );
	const notes = getAllNotes( inbox ) as Note[];
	const hiddenNoteIds = getHiddenNoteIds( inbox );

	const filter = getFilters( ( note ) => getIsNoteRead( inbox, note ) )[ filterName ];
	// Keep the selected note in the navigation list at its natural position even
	// if it no longer matches the active filter. Opening a note marks it read,
	// so on the "Unread" tab the selected note would otherwise drop out of the
	// list — losing its index and disabling prev/next navigation.
	const visibleNotes = notes.filter(
		( note ) =>
			hiddenNoteIds[ note.id ] !== true &&
			( filter.filter( note ) || String( note.id ) === selectedNoteId )
	);
	const selectedNote =
		selectedNoteId !== undefined
			? notes.find( ( note ) => String( note.id ) === selectedNoteId )
			: undefined;

	useEffect( () => {
		if (
			! isLoading &&
			visibleNotes.length &&
			visibleNotes[ visibleNotes.length - 1 ].id === selectedNote?.id
		) {
			client?.loadMore();
		}
	}, [ isLoading, visibleNotes, selectedNote, client ] );

	const selectedIndex = selectedNote
		? visibleNotes.findIndex( ( note ) => note.id === selectedNote.id )
		: -1;
	const hasPreviousNote = selectedIndex > 0;
	const hasNextNote = selectedIndex >= 0 && selectedIndex < visibleNotes.length - 1;

	const goToNoteByDirection = ( direction: number ) => {
		if ( selectedIndex < 0 ) {
			return;
		}

		const newIndex = selectedIndex + direction;

		if ( newIndex >= 0 && newIndex < visibleNotes.length ) {
			setSelectedNoteId( String( visibleNotes[ newIndex ].id ) );
		}
	};

	const goToPreviousNote = () => goToNoteByDirection( -1 );
	const goToNextNote = () => goToNoteByDirection( 1 );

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
			switch ( event.key ) {
				case 'j':
				case 'ArrowDown':
					stopEvent( event );
					goToNextNote();
					break;
				case 'k':
				case 'ArrowUp':
					stopEvent( event );
					goToPreviousNote();
					break;
				case 'ArrowRight':
					if ( selectedNoteId !== undefined ) {
						stopEvent( event );
						setSelectedNoteId( undefined );
					}
					break;
			}
		};

		window.addEventListener( 'keydown', handleKeyDown, false );
		return () => {
			window.removeEventListener( 'keydown', handleKeyDown, false );
		};
	}, [ areKeyboardShortcutsEnabled, selectedNote, selectedNoteId ] ); // eslint-disable-line react-hooks/exhaustive-deps

	return { goToPreviousNote, goToNextNote, hasPreviousNote, hasNextNote };
}
