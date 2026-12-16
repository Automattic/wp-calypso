import { markAsRead as markNotificationRead } from '../../../../shared/read-status';
import * as requests from '../../../rest-client/wpcom';
import * as types from '../../action-types';
import { resetLocalRead } from '../../notes/actions';
import getNotes from '../../selectors/get-notes';

/** @type {number} number of ms a note marked as unread ignores what the server sends */
const LOCAL_UNREAD_PERSISTENCE = 10000;

const localUnreadHolds = {};

const clearLocalReadCache = ( noteId ) => {
	try {
		localStorage.removeItem( `note_read_status_${ noteId }` );
	} catch ( e ) {}
};

// Clear the local cache of read status
// if we get updated data from the server
export const clearReadCache = ( store, action ) => {
	const noteIds = action.notes ? action.notes.map( ( { id } ) => id ) : action.noteIds;

	noteIds.forEach( clearLocalReadCache );
};

// A response fetched before the note was marked as unread can land after it,
// so hold the local status for a while, like the like and approval overrides.
export const holdLocalUnread = ( store, { noteId } ) => {
	localUnreadHolds[ noteId ] = Date.now() + LOCAL_UNREAD_PERSISTENCE;
};

// A copy of the note requested after the hold is over decides its read status
// again, so a note read elsewhere stops showing as unread here.
// Only unread overrides are released: read ones keep working as before.
export const releaseLocalUnreads = (
	{ dispatch, getState },
	{ notes, requestedAt = Date.now() }
) => {
	const { noteReads } = getNotes( getState() );

	notes.forEach( ( { id } ) => {
		if ( noteReads[ id ] !== false ) {
			delete localUnreadHolds[ id ];
			return;
		}
		if ( requestedAt < ( localUnreadHolds[ id ] ?? 0 ) || requests.isReadStatusPending( id ) ) {
			return;
		}
		delete localUnreadHolds[ id ];
		dispatch( resetLocalRead( id ) );
	} );
};

export const markAsRead = ( { getState }, { noteId } ) =>
	markNotificationRead( getState, noteId, requests );

export default {
	[ types.NOTES_ADD ]: [ clearReadCache, releaseLocalUnreads ],
	[ types.NOTES_REMOVE ]: [ clearReadCache ],
	[ types.SELECT_NOTE ]: [ markAsRead ],
	[ types.UNREAD_NOTE ]: [ holdLocalUnread ],
};
