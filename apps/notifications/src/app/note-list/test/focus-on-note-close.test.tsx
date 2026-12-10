/**
 * @vitest-environment jsdom
 */
import { act, render } from '@testing-library/react';
import { Provider } from 'react-redux';
import { vi } from 'vitest';
import { init as initStore } from '../../../panel/state';
import actions from '../../../panel/state/actions';
import { AppProvider } from '../../context';
import NoteList from '../index';
import type { FilterName } from '../../types';

const noop = () => {};
const client = { hasMoreNotes: () => false, loadMore: noop, setFilter: noop };

const makeNote = ( id: number, label: string ) => ( {
	id,
	type: 'comment',
	read: 0,
	noticon: '',
	timestamp: `2026-06-0${ id % 10 }T00:00:00+00:00`,
	title: `${ label } title`,
	subject: [ { text: label, ranges: [], media: [] } ],
	body: [],
} );

const noteList = (
	store: ReturnType< typeof initStore >,
	filterName: FilterName,
	selectedNoteId: string | undefined
) => (
	<Provider store={ store }>
		<AppProvider client={ client as never } locale="en">
			<div role="tabpanel" tabIndex={ 0 }>
				<NoteList
					filterName={ filterName }
					selectedNoteId={ selectedNoteId }
					setSelectedNoteId={ noop }
				/>
			</div>
		</AppProvider>
	</Provider>
);

/**
 * Renders the tab with the given note open, then closes it with the focus on the page, as when the
 * focused control in the open note goes away with it.
 */
const openThenClose = (
	store: ReturnType< typeof initStore >,
	filterName: FilterName,
	noteId: string,
	beforeClose: () => void = noop
) => {
	const view = render( noteList( store, filterName, noteId ) );
	act( beforeClose );
	view.rerender( noteList( store, filterName, undefined ) );
	return view;
};

const row = ( container: HTMLElement, noteId: number ) =>
	container.querySelector( `.dataviews-view-list__item[id$="-${ noteId }-item-wrapper"]` );

describe( 'NoteList focus when the open note closes', () => {
	const scrollIntoView = vi.fn();

	beforeAll( () => {
		Element.prototype.scrollIntoView = scrollIntoView;
	} );

	beforeEach( () => {
		scrollIntoView.mockClear();
	} );

	it( "moves the focus to the closed note's row and scrolls it into view", () => {
		const store = initStore();
		store.dispatch(
			actions.notes.addNotes( [ makeNote( 801, 'First' ), makeNote( 802, 'Second' ) ] )
		);
		store.dispatch( actions.ui.loadedNotes() );

		const { container } = openThenClose( store, 'all', '802' );

		expect( row( container, 802 ) ).toHaveFocus();
		expect( scrollIntoView ).toHaveBeenCalledWith( { block: 'nearest' } );
	} );

	it( 'moves the focus to the next row when the closed note was moved to the trash', () => {
		const store = initStore();
		store.dispatch(
			actions.notes.addNotes( [
				makeNote( 803, 'Newest' ),
				makeNote( 802, 'Trashed' ),
				makeNote( 801, 'Oldest' ),
			] )
		);
		store.dispatch( actions.ui.loadedNotes() );

		const { container } = openThenClose( store, 'all', '802', () =>
			store.dispatch( actions.notes.trashNote( 802 ) )
		);

		expect( row( container, 801 ) ).toHaveFocus();
	} );

	// A refresh while the note is open drops it from the Unread list, which keeps it only while it is open.
	it( 'moves the focus to the next row when the closed note was read on the Unread tab', () => {
		const store = initStore();
		store.dispatch(
			actions.notes.addNotes( [
				makeNote( 803, 'Newest' ),
				makeNote( 802, 'Read on opening' ),
				makeNote( 801, 'Oldest' ),
			] )
		);
		store.dispatch( actions.notes.setFilteredNoteIds( 'unread', [ 803, 802, 801 ] ) );
		store.dispatch( actions.ui.loadedNotes() );

		const { container } = openThenClose( store, 'unread' as FilterName, '802', () => {
			store.dispatch( actions.notes.readNote( 802 ) );
			store.dispatch( actions.notes.setFilteredNoteIds( 'unread', [ 803, 801 ] ) );
		} );

		expect( row( container, 802 ) ).toBeNull();
		expect( row( container, 801 ) ).toHaveFocus();
	} );

	it( 'moves the focus to the previous row when the closed note was the last one', () => {
		const store = initStore();
		store.dispatch(
			actions.notes.addNotes( [ makeNote( 802, 'Newest' ), makeNote( 801, 'Read on opening' ) ] )
		);
		store.dispatch( actions.notes.setFilteredNoteIds( 'unread', [ 802, 801 ] ) );
		store.dispatch( actions.ui.loadedNotes() );

		const { container } = openThenClose( store, 'unread' as FilterName, '801', () => {
			store.dispatch( actions.notes.readNote( 801 ) );
			store.dispatch( actions.notes.setFilteredNoteIds( 'unread', [ 802 ] ) );
		} );

		expect( row( container, 802 ) ).toHaveFocus();
	} );

	it( "moves the focus to the tab's panel when the closed note was the only one", () => {
		const store = initStore();
		store.dispatch( actions.notes.addNotes( [ makeNote( 801, 'Read on opening' ) ] ) );
		store.dispatch( actions.notes.setFilteredNoteIds( 'unread', [ 801 ] ) );
		store.dispatch( actions.ui.loadedNotes() );

		const { getByRole } = openThenClose( store, 'unread' as FilterName, '801', () => {
			store.dispatch( actions.notes.readNote( 801 ) );
			store.dispatch( actions.notes.setFilteredNoteIds( 'unread', [] ) );
		} );

		expect( getByRole( 'tabpanel' ) ).toHaveFocus();
	} );

	it( 'moves the focus to the next row when a refresh dropped the closed note while it was open', () => {
		const store = initStore();
		store.dispatch(
			actions.notes.addNotes( [
				makeNote( 803, 'Newest' ),
				makeNote( 802, 'Removed' ),
				makeNote( 801, 'Oldest' ),
			] )
		);
		store.dispatch( actions.notes.setFilteredNoteIds( 'unread', [ 803, 802, 801 ] ) );
		store.dispatch( actions.ui.loadedNotes() );

		const { container } = openThenClose( store, 'unread' as FilterName, '802', () => {
			store.dispatch( actions.notes.removeNotes( [ 802 ] ) );
			store.dispatch( actions.notes.setFilteredNoteIds( 'unread', [ 803, 801 ] ) );
		} );

		expect( row( container, 801 ) ).toHaveFocus();
	} );

	it( 'leaves the focus alone when it is somewhere else on the page', () => {
		const store = initStore();
		store.dispatch( actions.notes.addNotes( [ makeNote( 801, 'Only' ) ] ) );
		store.dispatch( actions.ui.loadedNotes() );
		const outside = document.createElement( 'button' );
		document.body.append( outside );

		const { container } = openThenClose( store, 'all', '801', () => outside.focus() );

		expect( outside ).toHaveFocus();
		expect( row( container, 801 ) ).not.toHaveFocus();
		outside.remove();
	} );
} );
