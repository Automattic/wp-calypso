import { reportError, reportRequestError } from '../panel/helpers/log-error';
import { recordTracksEvent } from '../panel/helpers/stats';
import { bumpStat } from '../panel/rest-client/bump-stat';
import getIsNoteRead from '../panel/state/selectors/get-is-note-read';
import getNote from '../panel/state/selectors/get-note';

export const markAsRead = ( getState, noteId, { markPostAsSeen, markReadStatus } ) => {
	const state = getState();
	const note = getNote( state, noteId );

	if ( ! note || getIsNoteRead( state, note ) ) {
		return;
	}

	const isSeenSupportedType = note.type === 'automattcher' || note.type === 'new_post';
	const hasRequiredIds = note.meta && note.meta.ids && note.meta.ids.site && note.meta.ids.post;
	if ( isSeenSupportedType && hasRequiredIds ) {
		// Mark post as seen if notification is open.
		markPostAsSeen( note.meta.ids.site, note.meta.ids.post );
	}

	// If the note hasn't yet been marked as read then mark it
	try {
		localStorage.setItem( `note_read_status_${ noteId }`, '1' );
	} catch ( e ) {}

	bumpStat( 'notes-read-type', note.type );

	markReadStatus( noteId, true, ( error, data ) => {
		if ( error || ! data.success ) {
			if ( error ) {
				reportRequestError( 'read', error );
			} else {
				reportError( 'read', data );
			}
			try {
				return localStorage.removeItem( `note_read_status_${ noteId }` );
			} catch ( e ) {}
		}

		if ( ! getIsNoteRead( getState(), note ) ) {
			return;
		}

		try {
			localStorage.setItem( `note_read_status_${ noteId }`, '1' );
		} catch ( e ) {}
	} );
};

// `success` is true even when nothing changed. `updated` lists the notes the
// request touched that are unread afterwards, so that is the confirmation.
const isUnreadOnServer = ( response, noteId ) =>
	!! response?.success &&
	( ! Array.isArray( response.updated ) ||
		response.updated.map( String ).includes( String( noteId ) ) );

/**
 * Marks a note as unread, reverting to read if the server rejects it.
 */
export const markUnread = ( note, restClient, setRead, send ) => {
	recordTracksEvent( 'calypso_notification_note_unread', {
		note_type: note.type,
	} );

	try {
		localStorage.setItem( `note_read_status_${ note.id }`, '0' );
	} catch ( e ) {}

	setRead( false );

	send( ( error, response ) => {
		if ( error || ! isUnreadOnServer( response, note.id ) ) {
			if ( error ) {
				reportRequestError( 'unread', error );
			} else {
				reportError( 'unread', response );
			}
			try {
				localStorage.setItem( `note_read_status_${ note.id }`, '1' );
			} catch ( e ) {}

			setRead( true );
			return;
		}

		restClient?.refreshFilteredNotes();
	} );
};
