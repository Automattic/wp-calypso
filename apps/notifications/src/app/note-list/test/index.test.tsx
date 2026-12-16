/**
 * @vitest-environment jsdom
 */
import { render, screen, waitFor, act, fireEvent } from '@testing-library/react';
import { resetInbox } from '../../../testing-library/reset-inbox';
import { AppProvider } from '../../context';
import { inboxData, hideNote } from '../../inbox-cache';
import NoteList from '../index';
import type { FilterName } from '../../types';

const noop = () => {};
const client = { hasMoreNotes: () => false, loadMore: noop, setFilter: noop };

const makeNote = ( id: number, label: string, type = 'comment' ) => ( {
	id,
	type,
	read: 0,
	noticon: '',
	timestamp: `2026-06-0${ id % 10 }T00:00:00+00:00`,
	title: `${ label } title`,
	subject: [ { text: label, ranges: [], media: [] } ],
	body: [],
} );

const noteListTab = (
	filterName: FilterName,
	clientOverride: Partial< typeof client > = {},
	selectedNoteId: string | undefined = undefined
) => (
	<AppProvider client={ { ...client, ...clientOverride } as never } locale="en">
		<NoteList
			filterName={ filterName }
			selectedNoteId={ selectedNoteId }
			setSelectedNoteId={ noop }
		/>
	</AppProvider>
);

const renderTab = ( ...args: Parameters< typeof noteListTab > ) => render( noteListTab( ...args ) );

const renderUnread = () => renderTab( 'unread' as FilterName );

describe( 'NoteList loading state', () => {
	beforeAll( () => {
		Element.prototype.scrollIntoView = noop;
	} );

	it( 'shows the loader, not the empty message, while a filtered fetch is in flight', async () => {
		resetInbox();
		// Settle once with an empty (but fetched) unread list so DataViews has mounted
		// and shows its empty state.
		inboxData.setFilteredNoteIds( 'unread', [] );
		inboxData.loadedNotes();
		const { container } = renderUnread();
		expect( screen.getByText( "You're all caught up!" ) ).toBeVisible();

		// A filtered fetch begins: loading is true while the data is still empty.
		act( () => {
			inboxData.loadNotes( { filter: 'unread' } );
		} );

		// The "all caught up" message must not show until the fetch settles.
		await waitFor( () =>
			expect( screen.queryByText( "You're all caught up!" ) ).not.toBeInTheDocument()
		);
		expect( container.querySelector( '.components-spinner' ) ).toBeTruthy();
	} );

	// Regression: the always-running unfiltered background poll clears the shared
	// loading flag, but it must not expose the Unread empty message while a
	// filtered fetch is still in flight (the "loading → empty → list" flash).
	it( 'keeps the loader when the background poll clears shared loading mid-fetch', async () => {
		resetInbox();
		inboxData.setFilteredNoteIds( 'unread', [] );
		inboxData.loadedNotes();
		const { container } = renderUnread();
		expect( screen.getByText( "You're all caught up!" ) ).toBeVisible();

		// The Unread fetch begins.
		act( () => {
			inboxData.loadNotes( { filter: 'unread' } );
		} );
		await waitFor( () =>
			expect( screen.queryByText( "You're all caught up!" ) ).not.toBeInTheDocument()
		);

		// A background all-notes poll completes and clears the shared loading flag
		// while the filtered fetch is still in flight: the message must stay hidden.
		act( () => {
			inboxData.loadedNotes();
		} );
		await waitFor( () =>
			expect( screen.queryByText( "You're all caught up!" ) ).not.toBeInTheDocument()
		);
		expect( container.querySelector( '.components-spinner' ) ).toBeTruthy();
	} );

	// Regression: a refetch that empties the Unread list mid-flight must not
	// unmount DataViews — it binds its scroll listener once, on mount.
	it( 'keeps DataViews mounted when the Unread list empties mid-fetch', () => {
		resetInbox();
		inboxData.addNotes( [ makeNote( 800, 'Unread one' ) ] );
		inboxData.setFilteredNoteIds( 'unread', [ 800 ] );
		inboxData.loadedNotes();
		const { container } = renderUnread();

		const dataViews = container.querySelector( '.dataviews-layout__container' );
		expect( dataViews ).toBeTruthy();

		// A refetch empties the id list and flips loading on: the list is empty while
		// the request is in flight.
		act( () => {
			inboxData.setFilteredNoteIds( 'unread', [] );
			inboxData.loadNotes( { filter: 'unread' } );
		} );

		// The same DataViews node is still mounted — it was not swapped for the
		// full-panel loader and remounted.
		expect( container.querySelector( '.dataviews-layout__container' ) ).toBe( dataViews );
	} );

	it( 'renders only the notes in the unread id list, not the whole cache', () => {
		resetInbox();
		// Two cached notes the client would both treat as unread; only one is in
		// the server's unread id list.
		inboxData.addNotes( [ makeNote( 800, 'In unread list' ), makeNote( 801, 'Only in cache' ) ] );
		inboxData.setFilteredNoteIds( 'unread', [ 800 ] );
		inboxData.loadedNotes();

		renderUnread();

		expect( screen.getByText( 'In unread list' ) ).toBeVisible();
		expect( screen.queryByText( 'Only in cache' ) ).not.toBeInTheDocument();
	} );

	// A note read in-app leaves the Unread view even though the server id list
	// still contains it (the read predicate runs on top of the list).
	it( 'excludes a read note from the Unread view even if it is in the id list', () => {
		resetInbox();
		inboxData.addNotes( [ makeNote( 800, 'Unread one' ), makeNote( 801, 'Unread two' ) ] );
		inboxData.setFilteredNoteIds( 'unread', [ 800, 801 ] );
		inboxData.readNote( 800 );
		inboxData.loadedNotes();

		renderUnread();

		expect( screen.queryByText( 'Unread one' ) ).not.toBeInTheDocument();
		expect( screen.getByText( 'Unread two' ) ).toBeVisible();
	} );

	it( 'keeps the open note in the Unread view after it is read', () => {
		resetInbox();
		inboxData.addNotes( [ makeNote( 800, 'Unread one' ), makeNote( 801, 'Unread two' ) ] );
		inboxData.setFilteredNoteIds( 'unread', [ 801, 800 ] );
		inboxData.readNote( 800 );
		inboxData.loadedNotes();

		renderTab( 'unread' as FilterName, {}, '800' );

		expect( screen.getByText( 'Unread one' ) ).toBeVisible();
		expect( screen.getByText( 'Unread two' ) ).toBeVisible();
	} );

	it( 'keeps the open note in its place once the server no longer lists it as unread', () => {
		resetInbox();
		inboxData.addNotes( [
			makeNote( 801, 'Oldest' ),
			makeNote( 802, 'Open note' ),
			makeNote( 803, 'Newest' ),
		] );
		inboxData.readNote( 802 );
		inboxData.setFilteredNoteIds( 'unread', [ 803, 801 ] );
		inboxData.loadedNotes();

		renderTab( 'unread' as FilterName, {}, '802' );

		expect(
			screen.getAllByText( /^(Oldest|Open note|Newest)$/ ).map( ( row ) => row.textContent )
		).toEqual( [ 'Newest', 'Open note', 'Oldest' ] );
	} );

	it( 'drops a read note from the Unread view once another note is open', () => {
		resetInbox();
		inboxData.addNotes( [ makeNote( 800, 'Unread one' ), makeNote( 801, 'Unread two' ) ] );
		inboxData.setFilteredNoteIds( 'unread', [ 801, 800 ] );
		inboxData.readNote( 800 );
		inboxData.loadedNotes();

		renderTab( 'unread' as FilterName, {}, '801' );

		expect( screen.queryByText( 'Unread one' ) ).not.toBeInTheDocument();
		expect( screen.getByText( 'Unread two' ) ).toBeVisible();
	} );

	it( 'excludes a trashed note from the Unread view', () => {
		resetInbox();
		inboxData.addNotes( [ makeNote( 810, 'Keep me' ), makeNote( 811, 'Trash me' ) ] );
		inboxData.setFilteredNoteIds( 'unread', [ 810, 811 ] );
		hideNote( 811 );
		inboxData.loadedNotes();

		renderUnread();

		expect( screen.getByText( 'Keep me' ) ).toBeVisible();
		expect( screen.queryByText( 'Trash me' ) ).not.toBeInTheDocument();
	} );

	// Reading a note in-app must drop the row's unread indicator right away,
	// before any server refetch flips the note's raw `read` flag. The indicator
	// is the `is-unread` class on each unread row's subject.
	it( 'drops the unread styling from a row the moment its note is read', async () => {
		resetInbox();
		inboxData.addNotes( [ makeNote( 950, 'Read me' ) ] );
		inboxData.loadedNotes();

		renderTab( 'all' as FilterName );

		const getRow = () => screen.getByText( 'Read me' ).closest( '[role="article"]' );
		expect( getRow()?.querySelector( '.is-unread' ) ).toBeInTheDocument();

		act( () => {
			inboxData.readNote( 950 );
		} );

		await waitFor( () =>
			expect( getRow()?.querySelector( '.is-unread' ) ).not.toBeInTheDocument()
		);
	} );

	// Past the first page, DataViews moves its window down but keeps earlier rows
	// on screen. Reading one of those rows must still drop its unread styling.
	it( 'drops the unread styling from an earlier row after scrolling past the first page', async () => {
		resetInbox();
		const notes = Array.from( { length: 40 }, ( _, index ) => ( {
			...makeNote( 1000 + index, `Unread ${ index + 1 }` ),
			timestamp: new Date( Date.UTC( 2026, 5, 30 ) - index * 60_000 ).toISOString(),
		} ) );
		inboxData.addNotes( notes );
		inboxData.setFilteredNoteIds(
			'unread',
			notes.map( ( note ) => note.id )
		);
		inboxData.loadedNotes();

		const { container } = renderUnread();
		const scroller = container.querySelector( '.dataviews-layout__container' ) as HTMLElement;
		Object.defineProperties( scroller, {
			scrollHeight: { configurable: true, value: 4000 },
			clientHeight: { configurable: true, value: 500 },
			scrollTop: { configurable: true, value: 3500 },
		} );
		act( () => {
			fireEvent.scroll( scroller );
		} );
		expect( screen.getByText( 'Unread 40' ) ).toBeInTheDocument();

		const getRow = () => screen.getByText( 'Unread 1' ).closest( '[role="article"]' );
		act( () => {
			inboxData.readNote( 1000 );
		} );

		await waitFor( () =>
			expect( getRow()?.querySelector( '.is-unread' ) ).not.toBeInTheDocument()
		);
	} );

	// A comment awaiting approval is flagged in its row, the way the old panel did.
	it( 'flags a comment awaiting approval in its row', () => {
		resetInbox();
		const pending = {
			...makeNote( 800, 'Unapproved comment' ),
			body: [ { text: 'Nice post', actions: { 'approve-comment': false } } ],
		};
		const approved = {
			...makeNote( 801, 'Approved comment' ),
			body: [ { text: 'Nice post', actions: { 'approve-comment': true } } ],
		};
		inboxData.addNotes( [ pending, approved ] );
		inboxData.loadedNotes();

		renderTab( 'all' as FilterName );

		const pendingRow = screen.getByText( 'Unapproved comment' ).closest( '[role="article"]' );
		expect( pendingRow ).toHaveTextContent( 'Pending' );
		expect(
			screen.getByText( 'Approved comment' ).closest( '[role="article"]' )
		).not.toHaveTextContent( 'Pending' );
	} );

	// The open note's row is marked from live state for the same reason: an earlier
	// row DataViews is no longer refreshing must still show the highlight.
	it( 'shows the open-note highlight on an earlier row after scrolling past the first page', () => {
		resetInbox();
		const notes = Array.from( { length: 40 }, ( _, index ) => ( {
			...makeNote( 1000 + index, `Unread ${ index + 1 }` ),
			timestamp: new Date( Date.UTC( 2026, 5, 30 ) - index * 60_000 ).toISOString(),
		} ) );
		inboxData.addNotes( notes );
		inboxData.setFilteredNoteIds(
			'unread',
			notes.map( ( note ) => note.id )
		);
		inboxData.loadedNotes();

		const { container, rerender } = renderUnread();
		const scroller = container.querySelector( '.dataviews-layout__container' ) as HTMLElement;
		Object.defineProperties( scroller, {
			scrollHeight: { configurable: true, value: 4000 },
			clientHeight: { configurable: true, value: 500 },
			scrollTop: { configurable: true, value: 3500 },
		} );
		act( () => {
			fireEvent.scroll( scroller );
		} );
		expect( screen.getByText( 'Unread 40' ) ).toBeInTheDocument();

		rerender( noteListTab( 'unread' as FilterName, {}, '1000' ) );

		const active = container.querySelectorAll( '.wpnc__subject.is-active' );
		expect( active ).toHaveLength( 1 );
		expect( active[ 0 ].textContent ).toContain( 'Unread 1' );
	} );

	it( 'renders time-grouped section headers in newest-first order', () => {
		resetInbox();
		const today = new Date().toISOString();
		inboxData.addNotes( [
			{ ...makeNote( 700, 'Fresh note' ), timestamp: today },
			{ ...makeNote( 701, 'Ancient note' ), timestamp: '2020-01-01T00:00:00+00:00' },
		] );
		inboxData.loadedNotes();

		const { container } = renderTab( 'all' as FilterName );

		const headers = Array.from(
			container.querySelectorAll( '.dataviews-view-list__group-header' )
		).map( ( el ) => el.textContent );
		expect( headers ).toEqual( [ 'Today', 'Older than a month' ] );
	} );

	it( 'renders the Comments tab from the server filtered id list, not the whole cache', () => {
		resetInbox();
		// Both notes are cached, but only the comment is in the server's filtered id
		// list for the Comments tab; the like is not, so it must not render.
		inboxData.addNotes( [
			makeNote( 900, 'A comment', 'comment' ),
			makeNote( 901, 'A like', 'like' ),
		] );
		inboxData.setFilteredNoteIds( 'comments', [ 900 ] );
		inboxData.loadedNotes();

		renderTab( 'comments' as FilterName );

		expect( screen.getByText( 'A comment' ) ).toBeVisible();
		expect( screen.queryByText( 'A like' ) ).not.toBeInTheDocument();
	} );

	// Once the filtered fetch is exhausted (no more to page), a background poll must
	// not flash the spinner over the settled empty message.
	it( 'keeps the empty message on a settled filtered tab during a refresh', () => {
		resetInbox();
		inboxData.setFilteredNoteIds( 'comments', [] );
		inboxData.loadedNotes();
		renderTab( 'comments' as FilterName ); // client.hasMoreNotes() is false
		expect( screen.getByText( 'No new comments yet!' ) ).toBeVisible();

		act( () => {
			inboxData.loadNotes();
		} );

		expect( screen.getByText( 'No new comments yet!' ) ).toBeVisible();
	} );

	// While a filtered tab still has notes to page, show the spinner rather than
	// flashing its empty message before matching notes arrive.
	it( 'shows the loader on a filtered tab while more notes are pageable', () => {
		resetInbox();
		inboxData.loadedNotes();
		const { container } = renderTab( 'comments' as FilterName, {
			hasMoreNotes: () => true,
		} );

		expect( screen.queryByText( 'No new comments yet!' ) ).not.toBeInTheDocument();
		expect( container.querySelector( '.components-spinner' ) ).toBeTruthy();
	} );

	// A tab that has never been fetched (no cached id list) shows the loader rather
	// than its empty message, since its first fetch is imminent.
	it( 'shows the loader on a never-fetched filtered tab', () => {
		resetInbox();
		inboxData.loadedNotes();
		const { container } = renderTab( 'comments' as FilterName );

		expect( screen.queryByText( 'No new comments yet!' ) ).not.toBeInTheDocument();
		expect( container.querySelector( '.components-spinner' ) ).toBeTruthy();
	} );

	// A never-fetched tab must defer DataViews until its first load settles, so it
	// never mounts mid-load (when DataViews renders no scroll container).
	it( 'defers mounting DataViews until a filtered tab has loaded', async () => {
		resetInbox();
		// Global loading has settled, but this tab has never fetched (no cached list).
		inboxData.loadedNotes();
		const { container } = renderTab( 'comments' as FilterName );

		// No DataViews yet — the full-panel spinner stands in.
		expect( container.querySelector( '.dataviews-layout__container' ) ).toBeNull();

		// Its list lands: DataViews mounts, now with the note (so its scroll
		// container is present).
		act( () => {
			inboxData.addNotes( [ makeNote( 900, 'A comment', 'comment' ) ] );
			inboxData.setFilteredNoteIds( 'comments', [ 900 ] );
		} );

		await waitFor( () =>
			expect( container.querySelector( '.dataviews-layout__container' ) ).toBeTruthy()
		);
		expect( await screen.findByText( 'A comment' ) ).toBeVisible();
	} );

	// A tab that settles empty mounts DataViews with its scroll container present
	// (it binds the listener there); notes arriving later render into that same
	// container without a remount.
	it( 'keeps the same DataViews when an empty filtered tab gains its first notes', async () => {
		resetInbox();
		inboxData.setFilteredNoteIds( 'comments', [] );
		inboxData.loadedNotes();
		const { container } = renderTab( 'comments' as FilterName );

		const emptyDataViews = container.querySelector( '.dataviews-layout__container' );
		expect( emptyDataViews ).toBeTruthy();

		act( () => {
			inboxData.addNotes( [ makeNote( 900, 'A comment', 'comment' ) ] );
			inboxData.setFilteredNoteIds( 'comments', [ 900 ] );
		} );

		expect( await screen.findByText( 'A comment' ) ).toBeVisible();
		expect( container.querySelector( '.dataviews-layout__container' ) ).toBe( emptyDataViews );
	} );

	// Keep-previous-data: a tab with a cached list renders it immediately, and a
	// silent refresh (which the client runs without dispatching any loading state
	// when a cached list already exists) never flashes a loader over it.
	it( 'renders a tab’s cached notes without a loader during a silent refresh', () => {
		resetInbox();
		inboxData.addNotes( [ makeNote( 900, 'A comment', 'comment' ) ] );
		inboxData.setFilteredNoteIds( 'comments', [ 900 ] );
		inboxData.loadedNotes();

		const { container } = renderTab( 'comments' as FilterName );
		expect( screen.getByText( 'A comment' ) ).toBeVisible();
		expect( container.querySelector( '.components-spinner' ) ).toBeFalsy();

		// The refresh lands and re-sets the same list — no loading was ever toggled,
		// so the notes stay put with no spinner.
		act( () => {
			inboxData.setFilteredNoteIds( 'comments', [ 900 ] );
		} );
		expect( screen.getByText( 'A comment' ) ).toBeVisible();
		expect( container.querySelector( '.components-spinner' ) ).toBeFalsy();
	} );

	// A cached tab must show its notes on switch-back even while another tab's fetch
	// still has the shared loading flag on — not the full-panel spinner.
	it( 'shows a cached tab’s notes while another tab is mid-fetch', () => {
		resetInbox();
		inboxData.addNotes( [ makeNote( 900, 'A comment', 'comment' ) ] );
		inboxData.setFilteredNoteIds( 'comments', [ 900 ] );
		// Another tab's fetch is in flight, so the shared loading flag is on.
		inboxData.loadNotes( { filter: 'unread' } );

		renderTab( 'comments' as FilterName );

		expect( screen.getByText( 'A comment' ) ).toBeVisible();
	} );

	// A cached tab loading more (its own fetch in flight) must keep its rows
	// rendered, so DataViews mounts loaded and binds its scroll listener — else
	// load-more dies after switching away and back mid-fetch.
	it( 'renders a cached tab’s rows while it is loading more', () => {
		resetInbox();
		inboxData.addNotes( [ makeNote( 900, 'A comment', 'comment' ) ] );
		inboxData.setFilteredNoteIds( 'comments', [ 900 ] );
		// This tab's own fetch is in flight (e.g. paging older notes).
		inboxData.loadNotes( { filter: 'comments' } );

		renderTab( 'comments' as FilterName );

		expect( screen.getByText( 'A comment' ) ).toBeVisible();
	} );

	it( 'marks only the open note row with the active highlight', () => {
		resetInbox();
		inboxData.addNotes( [ makeNote( 300, 'Open me' ), makeNote( 301, 'Other note' ) ] );
		inboxData.loadedNotes();

		const { container } = renderTab( 'all' as FilterName, {}, '300' );

		const active = container.querySelectorAll( '.wpnc__subject.is-active' );
		expect( active ).toHaveLength( 1 );
		expect( active[ 0 ].textContent ).toContain( 'Open me' );
	} );
} );
