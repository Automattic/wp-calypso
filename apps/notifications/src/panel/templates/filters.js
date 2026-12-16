import { getFilters as createFilters } from '../../shared/filters';
import { store } from '../state';
import getNoteIsRead from '../state/selectors/get-is-note-read';

export const getFilters = () =>
	createFilters( ( note ) => getNoteIsRead( store.getState(), note ) );
