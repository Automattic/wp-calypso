import { useSyncExternalStore } from 'react';
import type { Note } from './types';

/**
 * Notes the host app supplies itself, rendered alongside the server's notes with the same row
 * design. They live outside the Redux store, which is re-created when the app boots and only holds
 * what the server sent. A host also says what happens when one of its notes is opened.
 */

let localNotes: Note[] = [];
const listeners = new Set< () => void >();
const openHandlers = new Map< string, ( note: Note ) => void >();

export function setLocalNotes( notes: Note[] ) {
	localNotes = notes;
	listeners.forEach( ( listener ) => listener() );
}

export function useLocalNotes(): Note[] {
	return useSyncExternalStore(
		( listener ) => {
			listeners.add( listener );
			return () => {
				listeners.delete( listener );
			};
		},
		() => localNotes
	);
}

/** Runs `handler` instead of opening the note's detail view when a note of `type` is chosen. */
export function registerLocalNoteOpenHandler( type: string, handler: ( note: Note ) => void ) {
	openHandlers.set( type, handler );
	return () => {
		openHandlers.delete( type );
	};
}

export function getLocalNoteOpenHandler( type: string ) {
	return openHandlers.get( type );
}
