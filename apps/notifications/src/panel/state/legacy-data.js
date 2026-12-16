import * as requests from '../rest-client/wpcom';
import actions from './actions';
import { store } from './index';

const dispatch =
	( creator ) =>
	( ...args ) =>
		store.dispatch( creator( ...args ) );

export const legacyData = {
	requests,
	getInbox: () => store.getState(),
	emit: ( event ) => store.dispatch( event ),
	addNotes: dispatch( actions.notes.addNotes ),
	removeNotes: dispatch( actions.notes.removeNotes ),
	setFilteredNoteIds: dispatch( actions.notes.setFilteredNoteIds ),
	resetLocalRead: dispatch( actions.notes.resetLocalRead ),
	readNote: dispatch( actions.notes.readNote ),
	unreadNote: dispatch( actions.notes.unreadNote ),
	loadNotes: dispatch( actions.ui.loadNotes ),
	loadedNotes: dispatch( actions.ui.loadedNotes ),
	loadNotesFailed: dispatch( actions.ui.loadNotesFailed ),
};
