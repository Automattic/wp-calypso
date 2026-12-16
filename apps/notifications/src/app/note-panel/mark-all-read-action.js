import { reportError, reportRequestError } from '../../panel/helpers/log-error';
import { getTracksSurface, recordTracksEvent } from '../../panel/helpers/stats';
import { store } from '../../panel/state';
import { readNotes } from '../../panel/state/notes/actions';
import getAllNotes from '../../panel/state/selectors/get-all-notes';
import getIsNoteRead from '../../panel/state/selectors/get-is-note-read';

const toSeconds = ( timestamp ) => Math.floor( Date.parse( timestamp ) / 1000 );

/**
 * Marks every unread note on the account as read, loaded or not, and resolves with whether the server did it.
 *
 * Notes newer than the newest loaded one stay unread: they arrived after the count the person saw.
 */
const markAllRead = async ( restClient, markAllAsRead ) => {
	const { dispatch, getState } = store;
	const newestNote = getAllNotes( getState() )[ 0 ];
	if ( ! newestNote ) {
		return false;
	}
	const time = toSeconds( newestNote.timestamp );
	const surface = getTracksSurface();

	let response;
	try {
		response = await markAllAsRead( time );
	} catch ( error ) {
		reportRequestError( 'read-all', error );
		return false;
	}
	if ( ! response?.success ) {
		reportError( 'read-all', response );
		return false;
	}

	recordTracksEvent( 'calypso_notification_mark_all_read', { surface, count: response.count } );

	const state = getState();
	const noteIds = getAllNotes( state )
		.filter( ( note ) => toSeconds( note.timestamp ) <= time && ! getIsNoteRead( state, note ) )
		.map( ( note ) => note.id );

	// The stored status tells other tabs, and outlasts a reload until the server sends the notes again.
	noteIds.forEach( ( noteId ) => {
		try {
			localStorage.setItem( `note_read_status_${ noteId }`, '1' );
		} catch ( e ) {}
	} );

	dispatch( readNotes( noteIds ) );
	restClient?.refreshFilteredNotes();

	return true;
};

export default markAllRead;
