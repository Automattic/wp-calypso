/**
 * @vitest-environment jsdom
 */
import { act, render } from '@testing-library/react';
import { vi } from 'vitest';
import { resetInbox } from '../../../testing-library/reset-inbox';
import { AppProvider } from '../../context';
import { inboxData, hideNote } from '../../inbox-cache';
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

const noteList = ( filterName: FilterName, selectedNoteId: string | undefined ) => (
	<AppProvider client={ client as never } locale="en">
		<div role="tabpanel" tabIndex={ 0 }>
			<NoteList
				filterName={ filterName }
				selectedNoteId={ selectedNoteId }
				setSelectedNoteId={ noop }
			/>
		</div>
	</AppProvider>
);

/**
 * Renders the tab with the given note open, then closes it with the focus on the page, as when the
 * focused control in the open note goes away with it.
 */
const openThenClose = (
	filterName: FilterName,
	noteId: string,
	beforeClose: () => void = noop
) => {
	const view = render( noteList( filterName, noteId ) );
	act( beforeClose );
	view.rerender( noteList( filterName, undefined ) );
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
		resetInbox();
		inboxData.addNotes( [ makeNote( 801, 'First' ), makeNote( 802, 'Second' ) ] );
		inboxData.loadedNotes();

		const { container } = openThenClose( 'all', '802' );

		expect( row( container, 802 ) ).toHaveFocus();
		expect( scrollIntoView ).toHaveBeenCalledWith( { block: 'nearest' } );
	} );

	it( 'moves the focus to the next row when the closed note was moved to the trash', () => {
		resetInbox();
		inboxData.addNotes( [
			makeNote( 803, 'Newest' ),
			makeNote( 802, 'Trashed' ),
			makeNote( 801, 'Oldest' ),
		] );
		inboxData.loadedNotes();

		const { container } = openThenClose( 'all', '802', () => hideNote( 802 ) );

		expect( row( container, 801 ) ).toHaveFocus();
	} );

	// A refresh while the note is open drops it from the Unread list, which keeps it only while it is open.
	it( 'moves the focus to the next row when the closed note was read on the Unread tab', () => {
		resetInbox();
		inboxData.addNotes( [
			makeNote( 803, 'Newest' ),
			makeNote( 802, 'Read on opening' ),
			makeNote( 801, 'Oldest' ),
		] );
		inboxData.setFilteredNoteIds( 'unread', [ 803, 802, 801 ] );
		inboxData.loadedNotes();

		const { container } = openThenClose( 'unread' as FilterName, '802', () => {
			inboxData.readNote( 802 );
			inboxData.setFilteredNoteIds( 'unread', [ 803, 801 ] );
		} );

		expect( row( container, 802 ) ).toBeNull();
		expect( row( container, 801 ) ).toHaveFocus();
	} );

	it( 'moves the focus to the previous row when the closed note was the last one', () => {
		resetInbox();
		inboxData.addNotes( [ makeNote( 802, 'Newest' ), makeNote( 801, 'Read on opening' ) ] );
		inboxData.setFilteredNoteIds( 'unread', [ 802, 801 ] );
		inboxData.loadedNotes();

		const { container } = openThenClose( 'unread' as FilterName, '801', () => {
			inboxData.readNote( 801 );
			inboxData.setFilteredNoteIds( 'unread', [ 802 ] );
		} );

		expect( row( container, 802 ) ).toHaveFocus();
	} );

	it( "moves the focus to the tab's panel when the closed note was the only one", () => {
		resetInbox();
		inboxData.addNotes( [ makeNote( 801, 'Read on opening' ) ] );
		inboxData.setFilteredNoteIds( 'unread', [ 801 ] );
		inboxData.loadedNotes();

		const { getByRole } = openThenClose( 'unread' as FilterName, '801', () => {
			inboxData.readNote( 801 );
			inboxData.setFilteredNoteIds( 'unread', [] );
		} );

		expect( getByRole( 'tabpanel' ) ).toHaveFocus();
	} );

	it( 'moves the focus to the next row when a refresh dropped the closed note while it was open', () => {
		resetInbox();
		inboxData.addNotes( [
			makeNote( 803, 'Newest' ),
			makeNote( 802, 'Removed' ),
			makeNote( 801, 'Oldest' ),
		] );
		inboxData.setFilteredNoteIds( 'unread', [ 803, 802, 801 ] );
		inboxData.loadedNotes();

		const { container } = openThenClose( 'unread' as FilterName, '802', () => {
			inboxData.removeNotes( [ 802 ] );
			inboxData.setFilteredNoteIds( 'unread', [ 803, 801 ] );
		} );

		expect( row( container, 801 ) ).toHaveFocus();
	} );

	it( 'leaves the focus alone when it is somewhere else on the page', () => {
		resetInbox();
		inboxData.addNotes( [ makeNote( 801, 'Only' ) ] );
		inboxData.loadedNotes();
		const outside = document.createElement( 'button' );
		document.body.append( outside );

		const { container } = openThenClose( 'all', '801', () => outside.focus() );

		expect( outside ).toHaveFocus();
		expect( row( container, 801 ) ).not.toHaveFocus();
		outside.remove();
	} );
} );
