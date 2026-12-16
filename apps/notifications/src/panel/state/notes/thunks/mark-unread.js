import { markUnread } from '../../../../shared/read-status';
import { markReadStatus } from '../../../rest-client/wpcom';
import { readNote, unreadNote } from '../actions';

export default ( note, restClient ) => ( dispatch ) =>
	markUnread(
		note,
		restClient,
		( read ) => dispatch( read ? readNote( note.id ) : unreadNote( note.id ) ),
		( done ) => markReadStatus( note.id, false, done )
	);
