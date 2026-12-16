import { notificationInboxQuery } from '@automattic/api-queries';
import { markAsRead } from '../shared/read-status';
import { emit } from './events';
import { queryClient } from './query-client';
import * as requests from './requests';

const OVERRIDE_DURATION = 10000;
const { queryKey } = notificationInboxQuery;
export const emptyInbox = {
	notes: {
		allNotes: {},
		filteredNoteIds: {},
		hiddenNoteIds: {},
		noteApprovals: {},
		noteLikes: {},
		noteReads: {},
		unreadUntil: {},
	},
	ui: { isLoading: true, filteredLoading: null, loadFailed: {} },
};

export const getInbox = () => queryClient.getQueryData( queryKey ) ?? emptyInbox;

function updateNotes( changes ) {
	queryClient.setQueryData( queryKey, ( { notes, ui } = emptyInbox ) => ( {
		notes: { ...notes, ...changes },
		ui,
	} ) );
}

const without = ( map, ids ) => {
	const copy = { ...map };
	ids.forEach( ( id ) => delete copy[ id ] );
	return copy;
};

function clearReadMarker( id ) {
	try {
		localStorage.removeItem( `note_read_status_${ id }` );
	} catch ( error ) {}
}

function addNotes( incoming, requestedAt = Date.now() ) {
	const { allNotes, noteReads, unreadUntil } = getInbox().notes;
	const updated = { ...allNotes };
	const released = [];
	for ( const note of incoming ) {
		const { id } = note;
		updated[ id ] = note;
		clearReadMarker( id );
		// A page requested before the write settled can still show the old status.
		if (
			noteReads[ id ] === false &&
			requestedAt >= unreadUntil[ id ] &&
			! requests.isReadStatusPending( id )
		) {
			released.push( id );
		}
	}
	updateNotes( {
		allNotes: updated,
		...( released.length && {
			noteReads: without( noteReads, released ),
			unreadUntil: without( unreadUntil, released ),
		} ),
	} );
}

function removeNotes( ids ) {
	ids.forEach( clearReadMarker );
	updateNotes( { allNotes: without( getInbox().notes.allNotes, ids ) } );
	emit( { type: 'NOTES_REMOVE', noteIds: ids, isComment: false } );
}

function setFilteredNoteIds( key, ids ) {
	updateNotes( { filteredNoteIds: { ...getInbox().notes.filteredNoteIds, [ key ]: ids } } );
}

function resetLocalRead( id ) {
	const { noteReads, unreadUntil } = getInbox().notes;
	updateNotes( {
		noteReads: without( noteReads, [ id ] ),
		unreadUntil: without( unreadUntil, [ id ] ),
	} );
}

export function readNotes( ids ) {
	const { noteReads, unreadUntil } = getInbox().notes;
	updateNotes( {
		noteReads: { ...noteReads, ...Object.fromEntries( ids.map( ( id ) => [ id, true ] ) ) },
		unreadUntil: without( unreadUntil, ids ),
	} );
}

function unreadNote( id ) {
	const { noteReads, unreadUntil } = getInbox().notes;
	updateNotes( {
		noteReads: { ...noteReads, [ id ]: false },
		unreadUntil: { ...unreadUntil, [ id ]: Date.now() + OVERRIDE_DURATION },
	} );
}

export function hideNote( id ) {
	updateNotes( { hiddenNoteIds: { ...getInbox().notes.hiddenNoteIds, [ id ]: true } } );
}

const timers = new Map();
function override( field, id, value ) {
	const client = queryClient;
	const key = `${ field }-${ id }`;
	clearTimeout( timers.get( key ) );
	updateNotes( { [ field ]: { ...getInbox().notes[ field ], [ id ]: value } } );
	timers.set(
		key,
		setTimeout( () => {
			timers.delete( key );
			if ( client === queryClient ) {
				updateNotes( { [ field ]: without( getInbox().notes[ field ], [ id ] ) } );
			}
		}, OVERRIDE_DURATION )
	);
}

export function approveNote( noteId, isApproved ) {
	override( 'noteApprovals', noteId, isApproved );
	emit( { type: 'APPROVE_NOTE', noteId, isApproved } );
}
export const likeNote = ( id, liked ) => override( 'noteLikes', id, liked );

function setLoading( type, { filter = null } = {} ) {
	const inbox = getInbox();
	const ui = { ...inbox.ui };
	const tab = filter ?? 'all';
	ui.isLoading = type === 'NOTES_LOADING';
	if ( filter ) {
		ui.filteredLoading = ui.isLoading ? filter : null;
	}
	if ( type === 'NOTES_LOAD_FAILED' ) {
		ui.loadFailed = { ...ui.loadFailed, [ tab ]: true };
	} else if ( type === 'NOTES_LOADED' ) {
		ui.loadFailed = without( ui.loadFailed, [ tab ] );
	}
	queryClient.setQueryData( queryKey, { ...inbox, ui } );
	emit( { type, filter } );
}

export const inboxData = {
	requests,
	getInbox,
	emit,
	addNotes,
	removeNotes,
	setFilteredNoteIds,
	resetLocalRead,
	readNote: ( id ) => readNotes( [ id ] ),
	unreadNote,
	loadNotes: ( options ) => setLoading( 'NOTES_LOADING', options ),
	loadedNotes: ( options ) => setLoading( 'NOTES_LOADED', options ),
	loadNotesFailed: ( options ) => setLoading( 'NOTES_LOAD_FAILED', options ),
};

export function openNote( id ) {
	markAsRead( getInbox, id, requests );
	readNotes( [ id ] );
}
