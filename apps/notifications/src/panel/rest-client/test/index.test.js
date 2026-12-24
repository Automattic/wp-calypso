/**
 * @vitest-environment jsdom
 */
import { vi } from 'vitest';
import { addTracksSurface } from '../../helpers/stats';
import { store, init as initState } from '../../state';
import actions from '../../state/actions';
import { addListeners, removeListeners } from '../../state/create-listener-middleware';
import getAllNotes from '../../state/selectors/get-all-notes';
import getFilteredLoading from '../../state/selectors/get-filtered-loading';
import getFilteredNoteIds from '../../state/selectors/get-filtered-note-ids';
import getIsLoading from '../../state/selectors/get-is-loading';
import getIsNoteRead from '../../state/selectors/get-is-note-read';
import hasLoadFailed from '../../state/selectors/has-load-failed';
import Client from '../index';
import { init } from '../wpcom';

vi.mock( '../../helpers/log-error', () => ( {
	reportRequestError: vi.fn(),
} ) );

// Mirrors settings.max_limit in the client.
const MAX_LIMIT = 1000;

// Every filtered test here uses the Unread tab; its id list is cached under its name.
const UNREAD_KEY = 'unread';

// Distinct, monotonic timestamps so ordering is unambiguous: a higher id is a
// newer note, so the lowest id is always the oldest (last) in the sorted list.
const makeNote = ( id ) => ( {
	id,
	type: 'comment',
	timestamp: new Date( Date.UTC( 2026, 5, 1, 0, 0, id ) ).toISOString(),
	subject: [ { text: `note ${ id }` } ],
	note_hash: `hash-${ id }`,
} );

const fullPage = ( count, startId ) =>
	Array.from( { length: count }, ( _, i ) => makeNote( startId - i ) );

const makeFollowNote = ( id, targetSiteId, actorSiteId = 700, noteHash = `hash-${ id }` ) => ( {
	...makeNote( id ),
	note_hash: noteHash,
	type: 'follow',
	meta: { ids: { site: targetSiteId } },
	body: [ { type: 'user', meta: { ids: { user: 400, site: actorSiteId } } } ],
} );

const listenForRenderNotes = () => {
	const renderNotesActions = [];
	const handlers = {
		APP_RENDER_NOTES: [ ( _store, action ) => renderNotesActions.push( action ) ],
	};
	store.dispatch( addListeners( handlers ) );
	return {
		actions: renderNotesActions,
		stop: () => store.dispatch( removeListeners( handlers ) ),
	};
};

describe( 'RestClient', () => {
	let getCalls;
	let client;
	let pinghubCallback;

	beforeEach( () => {
		vi.useFakeTimers();

		// The redux store is a shared singleton; re-init it so each test starts empty,
		// including the per-tab cached filtered id lists.
		initState();

		getCalls = [];
		pinghubCallback = undefined;
		init( {
			req: {
				get: ( path, query, callback ) => getCalls.push( { path, query, callback } ),
				post: () => Promise.resolve(),
			},
			pinghub: {
				connect: ( _path, callback ) => {
					pinghubCallback = callback;
				},
			},
		} );
		client = new Client();
		// Pretend the panel is open without going through setVisibility(), which
		// would kick off an unrelated fetch.
		client.isVisible = true;
		getCalls.length = 0;
	} );

	afterEach( () => {
		vi.clearAllTimers();
		vi.useRealTimers();
	} );

	// Seed the first window via the polling path and return its callback's notes.
	const seedFirstWindow = () => {
		client.getNotes();
		const firstWindow = fullPage( 10, 100 ); // ids 100..91, oldest is 91
		getCalls[ 0 ].callback( null, { notes: firstWindow, last_seen_time: 0 } );
		getCalls.length = 0;
	};

	describe( 'load-more pagination', () => {
		it( 'pages backwards with before=<oldest timestamp> and merges additively', () => {
			seedFirstWindow();
			const oldest = getAllNotes( store.getState() ).slice( -1 )[ 0 ];

			client.loadMore();

			expect( getCalls ).toHaveLength( 1 );
			// Fixed page size, anchored on the oldest loaded note's timestamp expressed
			// as the UNIX epoch seconds the endpoint's `before` cursor expects.
			expect( getCalls[ 0 ].query ).toMatchObject( {
				number: 10,
				before: Math.floor( Date.parse( oldest.timestamp ) / 1000 ),
			} );

			// A full older page merges in without dropping the first window.
			getCalls[ 0 ].callback( null, { notes: fullPage( 20, 90 ), last_seen_time: 0 } );
			const ids = getAllNotes( store.getState() ).map( ( note ) => note.id );
			expect( ids ).toContain( 100 ); // first window kept
			expect( ids ).toContain( 91 ); // first window kept
			expect( ids ).toContain( 71 ); // older page added
		} );

		it( 'retries a failed page after a backoff instead of re-requesting it straight away', () => {
			seedFirstWindow();
			client.subscribed = true;
			client.isShowing = true;

			client.loadMore();
			getCalls[ 0 ].callback( { status: 500, error: 'server_error' } );
			getCalls.length = 0;

			client.loadMore();
			vi.advanceTimersByTime( 29000 );
			expect( getCalls ).toHaveLength( 0 );

			vi.advanceTimersByTime( 1000 );
			expect( getCalls ).toHaveLength( 1 );
			expect( getCalls[ 0 ].query ).toHaveProperty( 'before' );
		} );

		it( 'does not retry a failed page while notifications are closed, and retries once reopened', () => {
			init( {
				req: {
					get: ( path, query, callback ) => getCalls.push( { path, query, callback } ),
					post: () => Promise.resolve(),
				},
				pinghub: { connect: () => {} },
			} );
			seedFirstWindow();
			client.subscribed = true;
			client.isShowing = true;

			client.loadMore();
			getCalls[ 0 ].callback( { status: 500, error: 'server_error' } );
			client.setVisibility( { isShowing: false, isVisible: true } );
			getCalls.length = 0;

			vi.advanceTimersByTime( 600000 );
			expect( getCalls.filter( ( call ) => call.query.before ) ).toHaveLength( 0 );

			client.setVisibility( { isShowing: true, isVisible: true } );
			getCalls
				.filter( ( call ) => ! call.query.before )
				.forEach( ( call ) =>
					call.callback( null, {
						notes: fullPage( 10, 100 ).map( ( { id, note_hash } ) => ( { id, note_hash } ) ),
					} )
				);
			vi.advanceTimersByTime( 1000 );
			expect( getCalls.filter( ( call ) => call.query.before ) ).toHaveLength( 1 );
		} );

		it( 'does not send before on the initial window fetch', () => {
			client.getNotes();
			expect( getCalls[ 0 ].query ).not.toHaveProperty( 'before' );
		} );

		it( 'advances the cursor on each successive page', () => {
			seedFirstWindow();

			client.loadMore();
			const firstBefore = getCalls[ 0 ].query.before;
			getCalls[ 0 ].callback( null, { notes: fullPage( 20, 90 ), last_seen_time: 0 } );

			getCalls.length = 0;
			client.loadMore();

			expect( getCalls ).toHaveLength( 1 );
			const secondBefore = getCalls[ 0 ].query.before;
			// Cursor (epoch seconds) walked further back in time as older notes loaded.
			expect( secondBefore ).toBeLessThan( firstBefore );
		} );

		it( 'stops paging once the server returns a short page', () => {
			seedFirstWindow();

			client.loadMore();
			// Fewer than the requested page means the server has nothing older.
			getCalls[ 0 ].callback( null, { notes: fullPage( 5, 90 ), last_seen_time: 0 } );

			expect( client.hasMoreNotes() ).toBe( false );

			getCalls.length = 0;
			client.loadMore();
			// No further request: load-more settles instead of walking to the max.
			expect( getCalls ).toHaveLength( 0 );
		} );

		it( 'requests the final slot plus the echoed anchor when one short of the cap', () => {
			// One short of max_limit leaves a single slot. An inclusive `before` echoes
			// the anchor back, so the page is sized to the slot plus one for that anchor
			// (number=2). ids (MAX_LIMIT)..2, oldest is id 2.
			store.dispatch( actions.notes.addNotes( fullPage( MAX_LIMIT - 1, MAX_LIMIT ) ) );
			client.listLoaded = true;

			client.loadMore();
			expect( getCalls ).toHaveLength( 1 );
			expect( getCalls[ 0 ].query.number ).toBe( 2 ); // remaining slot + echoed anchor

			// Server echoes the anchor (id 2) and returns the genuinely older note
			// (id 1), filling the window to the cap.
			getCalls[ 0 ].callback( null, {
				notes: [ makeNote( 2 ), makeNote( 1 ) ],
				last_seen_time: 0,
			} );

			expect( getAllNotes( store.getState() ) ).toHaveLength( MAX_LIMIT );
		} );

		it( 'latches when a capped page returns only the echoed anchor', () => {
			// Same one-short-of-cap setup, but the server is exhausted: the page returns
			// just the anchor. The no-new guard must latch instead of refetching.
			// ids (MAX_LIMIT)..2, oldest is id 2.
			store.dispatch( actions.notes.addNotes( fullPage( MAX_LIMIT - 1, MAX_LIMIT ) ) );
			client.listLoaded = true;

			client.loadMore();
			expect( getCalls ).toHaveLength( 1 );

			const oldest = getAllNotes( store.getState() ).slice( -1 )[ 0 ]; // id 2
			getCalls[ 0 ].callback( null, { notes: [ oldest ], last_seen_time: 0 } );

			expect( client.hasMoreNotes() ).toBe( false );

			getCalls.length = 0;
			client.loadMore();
			expect( getCalls ).toHaveLength( 0 );
		} );

		it( 'reports no more notes once the cap is reached', () => {
			// A full max_limit window loaded means we never page past the cap.
			store.dispatch( actions.notes.addNotes( fullPage( MAX_LIMIT, MAX_LIMIT ) ) );
			expect( client.hasMoreNotes() ).toBe( false );

			client.loadMore();
			expect( getCalls ).toHaveLength( 0 );
		} );

		// End-to-end against a server with effectively unlimited notes and an inclusive
		// `before` cursor (production WP.com behavior): the window must page all the way
		// to the cap despite each older page echoing the anchor back.
		it( 'loads exactly max_limit unique notes by paging to the cap', () => {
			const TOP_ID = MAX_LIMIT + 500; // server has more notes than the cap.
			// Map an inclusive `before` (epoch seconds) back to its anchor id and
			// return the anchor plus the notes immediately older than it.
			const epochBase = Math.floor( Date.parse( makeNote( 0 ).timestamp ) / 1000 );
			const respondInclusive = ( call ) => {
				const { number, before } = call.query;
				const startId = before === undefined ? TOP_ID : before - epochBase;
				const notes = [];
				for ( let i = 0; i < number && startId - i >= 1; i++ ) {
					notes.push( makeNote( startId - i ) );
				}
				call.callback( null, { notes, last_seen_time: 0 } );
			};

			client.getNotes();
			respondInclusive( getCalls[ 0 ] );

			// Bound is a runaway guard only; paging to the cap needs ~(MAX_LIMIT / 9)
			// load-mores since each inclusive page echoes its anchor back.
			for ( let i = 0; i < MAX_LIMIT && client.hasMoreNotes(); i++ ) {
				getCalls.length = 0;
				client.loadMore();
				if ( ! getCalls.length ) {
					break;
				}
				respondInclusive( getCalls[ getCalls.length - 1 ] );
			}

			const unique = new Set( getAllNotes( store.getState() ).map( ( n ) => n.id ) );
			expect( unique.size ).toBe( MAX_LIMIT );
		} );

		// A filtered (Unread) fetch drops older notes into the shared store. The All
		// view's load-more must pace off its own window (`noteList`), or the `before`
		// cursor jumps past unloaded notes and paging latches half-loaded.
		it( 'keeps paging the All view from its own window after an Unread visit', () => {
			// All view's first window: ids 100..91 (oldest loaded = 91).
			seedFirstWindow();

			// Visit Unread; the response includes a note far older than the window.
			client.setFilter( 'unread' );
			getCalls[ 0 ].callback( null, {
				notes: [ makeNote( 91 ), makeNote( 5 ) ],
				last_seen_time: 0,
			} );
			getCalls.length = 0;

			// Back to the All view.
			client.setFilter( 'all' );
			getCalls.length = 0;

			// Load-more must anchor on the All window's oldest (91), not the stray
			// unread note (5), and still consider there to be more to load.
			expect( client.hasMoreNotes() ).toBe( true );
			client.loadMore();

			expect( getCalls ).toHaveLength( 1 );
			expect( getCalls[ 0 ].query.before ).toBe(
				Math.floor( Date.parse( makeNote( 91 ).timestamp ) / 1000 )
			);

			// A full older page keeps the catch-up going instead of latching.
			getCalls[ 0 ].callback( null, { notes: fullPage( 10, 90 ), last_seen_time: 0 } );
			expect( client.hasMoreNotes() ).toBe( true );
		} );

		// Both hasMoreNotes and the request size must measure this view's own
		// window, not the shared store a filtered fetch can inflate to the cap —
		// otherwise the next page is requested as number=0 and the view stalls.
		it( 'keeps paging when a filtered fetch fills the shared store to the cap', () => {
			seedFirstWindow(); // All window: noteList = ids 100..91 (10 notes)
			// A filtered (Unread) visit dumps older notes into the store, filling it
			// to max_limit, while the All view's own window stays at 10.
			store.dispatch( actions.notes.addNotes( fullPage( 90, 90 ) ) ); // store now 100
			expect( client.hasMoreNotes() ).toBe( true );

			client.loadMore();
			expect( getCalls ).toHaveLength( 1 );
			// Anchored on the view's oldest (91) and sized off its own count (10 left
			// under the cap), not 0 from the full store.
			expect( getCalls[ 0 ].query ).toMatchObject( {
				number: 10,
				before: Math.floor( Date.parse( makeNote( 91 ).timestamp ) / 1000 ),
			} );
		} );
	} );

	describe( 'load-more tracking', () => {
		const trackedEvents = () =>
			( window._tkq || [] )
				.filter( ( [ , event ] ) => event === 'calypso_notification_load_more' )
				.map( ( [ , , properties ] ) => properties );

		beforeEach( () => {
			window._tkq = [];
		} );

		it( 'records the total after a load-more response lands on the all tab', () => {
			seedFirstWindow(); // ids 100..91, 10 loaded

			client.loadMore();
			expect( trackedEvents() ).toEqual( [] );
			// The inclusive `before` echoes the anchor (91) back with nine older
			// notes, so the total grows to 19, not 20.
			getCalls[ 0 ].callback( null, { notes: fullPage( 10, 91 ), last_seen_time: 0 } );

			expect( trackedEvents() ).toEqual( [ { filter: 'all', total: 19, reached_end: false } ] );
		} );

		it( 'flags reached_end when a short page exhausts the server', () => {
			seedFirstWindow();

			client.loadMore();
			getCalls[ 0 ].callback( null, { notes: fullPage( 5, 90 ), last_seen_time: 0 } ); // 90..86

			expect( trackedEvents() ).toEqual( [ { filter: 'all', total: 15, reached_end: true } ] );
		} );

		it( 'flags reached_end when a full page adds nothing new', () => {
			seedFirstWindow();

			client.loadMore();
			getCalls[ 0 ].callback( null, { notes: fullPage( 10, 100 ), last_seen_time: 0 } ); // all known

			expect( trackedEvents() ).toEqual( [ { filter: 'all', total: 10, reached_end: true } ] );
		} );

		it( 'names the surface shown when the load-more started, even if it has closed since', () => {
			seedFirstWindow();
			const removePanel = addTracksSurface( 'dashboard_panel' );

			client.loadMore();
			removePanel();
			getCalls[ 0 ].callback( null, { notes: fullPage( 10, 91 ), last_seen_time: 0 } );

			expect( trackedEvents() ).toEqual( [
				{ surface: 'dashboard_panel', filter: 'all', total: 19, reached_end: false },
			] );
		} );

		it( 'records nothing for the initial window or a poll refresh', () => {
			seedFirstWindow();

			client.getNotesList();
			getCalls[ 0 ].callback( null, { notes: fullPage( 10, 100 ), last_seen_time: 0 } );

			expect( trackedEvents() ).toEqual( [] );
		} );

		it( 'records nothing when a load-more fails', () => {
			seedFirstWindow();

			client.loadMore();
			getCalls[ 0 ].callback( { status: 500 }, null );

			expect( trackedEvents() ).toEqual( [] );
		} );

		it( 'records the active tab when paging a filtered tab', () => {
			client.setFilter( 'unread' );
			getCalls[ 0 ].callback( null, { notes: fullPage( 10, 209 ), last_seen_time: 0 } ); // 209..200
			getCalls.length = 0;

			client.loadMore();
			// Echoed anchor (200) plus nine older notes.
			getCalls[ 0 ].callback( null, { notes: fullPage( 10, 200 ), last_seen_time: 0 } );

			expect( trackedEvents() ).toEqual( [ { filter: 'unread', total: 19, reached_end: false } ] );
		} );

		it( 'flags reached_end when a filtered tab gets a short page', () => {
			client.setFilter( 'unread' );
			getCalls[ 0 ].callback( null, { notes: fullPage( 10, 209 ), last_seen_time: 0 } );
			getCalls.length = 0;

			client.loadMore();
			getCalls[ 0 ].callback( null, { notes: fullPage( 3, 200 ), last_seen_time: 0 } ); // 200..198

			expect( trackedEvents() ).toEqual( [ { filter: 'unread', total: 12, reached_end: true } ] );
		} );
	} );

	// The server stops building a list when the request nears its time or memory limit,
	// and says so with `incomplete`. Rows past the stop were never looked at.
	describe( 'a list the server cut short', () => {
		const cut = ( notes ) => ( { notes, last_seen_time: 0, incomplete: true } );
		const idsInStore = () => getAllNotes( store.getState() ).map( ( note ) => note.id );
		const beforeOf = ( id ) => Math.floor( Date.parse( makeNote( id ).timestamp ) / 1000 );
		const trackedEvents = () =>
			( window._tkq || [] )
				.filter( ( [ , event ] ) => event === 'calypso_notification_load_more' )
				.map( ( [ , , properties ] ) => properties );

		beforeEach( () => {
			window._tkq = [];
		} );

		it( 'keeps load-more available after a short first page on the All tab', () => {
			client.getNotes();
			getCalls[ 0 ].callback( null, cut( fullPage( 3, 100 ) ) );
			getCalls.length = 0;

			expect( client.hasMoreNotes( 'all' ) ).toBe( true );
			client.loadMore();
			expect( getCalls ).toHaveLength( 1 );
			expect( getCalls[ 0 ].query ).toMatchObject( { before: beforeOf( 98 ) } );
		} );

		it( 'shows "Try again" when an empty first page leaves nothing to page from', () => {
			client.getNotes();
			getCalls[ 0 ].callback( null, cut( [] ) );
			getCalls.length = 0;

			expect( hasLoadFailed( store.getState(), 'all' ) ).toBe( true );
			expect( getIsLoading( store.getState() ) ).toBe( false );
			client.loadMore();
			expect( getCalls ).toHaveLength( 0 );
		} );

		it( 'keeps the loaded notes when a refresh comes back empty', () => {
			seedFirstWindow(); // 100..91

			client.getNotes();
			getCalls[ 0 ].callback( null, cut( [] ) );

			expect( idsInStore() ).toEqual( fullPage( 10, 100 ).map( ( note ) => note.id ) );
			expect( hasLoadFailed( store.getState(), 'all' ) ).toBe( false );
			expect( client.hasMoreNotes( 'all' ) ).toBe( true );
		} );

		it( 'prunes only the notes the server looked at before it stopped', () => {
			seedFirstWindow(); // 100..91

			// 99 sits between two returned notes, so the server skipped it; 97..91 are
			// past the stop.
			client.getNotes();
			getCalls[ 0 ].callback( null, cut( [ makeNote( 100 ), makeNote( 98 ) ] ) );

			expect( idsInStore() ).toEqual( [ 100, 98, 97, 96, 95, 94, 93, 92, 91 ] );
		} );

		it( 'asks for a cut head again only when the list changes or the panel opens', () => {
			seedFirstWindow(); // 100..91
			const listed = ( notes ) => ( {
				notes: notes.map( ( { id, note_hash } ) => ( { id, note_hash } ) ),
				last_seen_time: 0,
			} );

			// Ten new notes arrive; the list check records their ids and asks for them.
			client.getNotesList();
			getCalls[ 0 ].callback( null, listed( fullPage( 10, 110 ) ) );
			expect( getCalls ).toHaveLength( 2 );
			getCalls[ 1 ].callback( null, cut( [ makeNote( 110 ) ] ) );
			getCalls.length = 0;

			// The server lists the same notes: asking would build the same slow notes again.
			client.getNotesList();
			getCalls[ 0 ].callback( null, listed( fullPage( 10, 110 ) ) );
			expect( getCalls ).toHaveLength( 1 );
			getCalls.length = 0;

			// Opening the panel asks once more.
			client.getNotesList( { fromPanel: true, askedByUser: true } );
			getCalls[ 0 ].callback( null, listed( fullPage( 10, 110 ) ) );
			expect( getCalls ).toHaveLength( 2 );
			expect( getCalls[ 1 ].query ).not.toHaveProperty( 'before' );
			getCalls[ 1 ].callback( null, cut( [ makeNote( 110 ) ] ) );
			getCalls.length = 0;

			// So does a change to the list.
			client.getNotesList();
			getCalls[ 0 ].callback( null, listed( fullPage( 10, 111 ) ) );
			expect( getCalls ).toHaveLength( 2 );
			getCalls[ 1 ].callback( null, cut( [ makeNote( 111 ), makeNote( 110 ) ] ) );
			getCalls.length = 0;

			// Load-more pages from a note that is in the store, not one only listed.
			client.loadMore();
			expect( getCalls ).toHaveLength( 1 );
			expect( getCalls[ 0 ].query ).toMatchObject( { before: beforeOf( 110 ) } );
		} );

		it( 'keeps the stored hash of a note a cut head never reached', () => {
			seedFirstWindow(); // 100..91
			const listed = fullPage( 10, 100 ).map( ( { id } ) => ( {
				id,
				note_hash: id === 95 ? 'hash-95-new' : `hash-${ id }`,
			} ) );

			// Note 95 changed; the head refresh stops before it.
			client.getNotesList();
			getCalls[ 0 ].callback( null, { notes: listed, last_seen_time: 0 } );
			getCalls[ 1 ].callback( null, cut( fullPage( 3, 100 ) ) );
			getCalls.length = 0;

			// The next check still sees 95 changed, so opening the panel fetches it.
			client.getNotesList( { fromPanel: true, askedByUser: true } );
			getCalls[ 0 ].callback( null, { notes: listed, last_seen_time: 0 } );
			expect( getCalls ).toHaveLength( 2 );
		} );

		it( 'keeps checking after a cut head on a new connection, until a check finds the same list', () => {
			seedFirstWindow(); // 100..91
			client.subscribed = true;
			client.mayHaveMissedNotes = true;
			const listed = { notes: fullPage( 10, 101 ), last_seen_time: 0 };

			client.getNotesList();
			getCalls[ 0 ].callback( null, listed );
			getCalls[ 1 ].callback( null, cut( [ makeNote( 101 ) ] ) );
			expect( client.mayHaveMissedNotes ).toBe( true );
			getCalls.length = 0;

			client.getNotesList();
			getCalls[ 0 ].callback( null, listed );
			expect( getCalls ).toHaveLength( 1 );
			expect( client.mayHaveMissedNotes ).toBe( false );
		} );

		it( 'waits for "Try again" after an empty first page, without asking again on its own', () => {
			client.getNotes();
			getCalls[ 0 ].callback( null, cut( [] ) );
			getCalls.length = 0;

			vi.advanceTimersByTime( 10 * 60 * 1000 );
			expect( getCalls ).toHaveLength( 0 );

			client.retryLoad();
			expect( getCalls ).toHaveLength( 1 );
			getCalls[ 0 ].callback( null, { notes: fullPage( 10, 100 ), last_seen_time: 0 } );
			expect( hasLoadFailed( store.getState(), 'all' ) ).toBe( false );
			expect( idsInStore() ).toHaveLength( 10 );
		} );

		it( 'keeps the loaded notes when a list check moved them out and the head comes back empty', () => {
			seedFirstWindow(); // 100..91
			const listed = {
				notes: fullPage( 10, 110 ).map( ( { id, note_hash } ) => ( { id, note_hash } ) ),
				last_seen_time: 0,
			};

			// Ten new notes push the loaded ones out of the checked window; the head is cut empty.
			client.getNotesList();
			getCalls[ 0 ].callback( null, listed );
			expect( idsInStore() ).toEqual( fullPage( 10, 100 ).map( ( note ) => note.id ) );
			getCalls[ 1 ].callback( null, cut( [] ) );
			getCalls.length = 0;

			expect( idsInStore() ).toEqual( fullPage( 10, 100 ).map( ( note ) => note.id ) );
			expect( hasLoadFailed( store.getState(), 'all' ) ).toBe( false );

			// The next check finds the same list and doesn't ask for the head again.
			client.main();
			expect( getCalls ).toHaveLength( 1 );
			expect( getCalls[ 0 ].query.fields ).toBe( 'id,note_hash' );
			getCalls[ 0 ].callback( null, listed );
			expect( getCalls ).toHaveLength( 1 );
		} );

		it( "doesn't ask again for a first load the server cut, until the list changes", () => {
			client.getNotes();
			getCalls[ 0 ].callback( null, cut( fullPage( 3, 100 ) ) );
			getCalls.length = 0;
			const listOf = ( notes ) => ( {
				notes: notes.map( ( { id, note_hash } ) => ( { id, note_hash } ) ),
				last_seen_time: 0,
			} );

			// Checks without live updates list the notes the head never reached.
			for ( let check = 0; check < 2; check++ ) {
				client.main();
				expect( getCalls ).toHaveLength( 1 );
				getCalls[ 0 ].callback( null, listOf( fullPage( 10, 100 ) ) );
				expect( getCalls ).toHaveLength( 1 );
				getCalls.length = 0;
			}

			// A new note at the top changes the list.
			client.main();
			getCalls[ 0 ].callback( null, listOf( [ makeNote( 101 ), ...fullPage( 9, 100 ) ] ) );
			expect( getCalls ).toHaveLength( 2 );
			expect( getCalls[ 1 ].query.fields ).not.toBe( 'id,note_hash' );
			expect( getCalls[ 1 ].query ).not.toHaveProperty( 'before' );
		} );

		it( 'asks for the head when a note changes after older pages filled in a cut first load', () => {
			client.getNotes();
			getCalls[ 0 ].callback( null, cut( fullPage( 3, 100 ) ) );
			client.loadMore();
			getCalls[ 1 ].callback( null, { notes: fullPage( 10, 98 ), last_seen_time: 0 } );
			getCalls.length = 0;
			const listed = fullPage( 10, 100 ).map( ( { id, note_hash } ) => ( { id, note_hash } ) );

			// Everything the server lists is loaded.
			client.main();
			getCalls[ 0 ].callback( null, { notes: listed, last_seen_time: 0 } );
			expect( getCalls ).toHaveLength( 1 );
			getCalls.length = 0;

			client.main();
			getCalls[ 0 ].callback( null, {
				notes: listed.map( ( note ) => ( note.id === 95 ? { ...note, note_hash: 1 } : note ) ),
				last_seen_time: 0,
			} );
			expect( getCalls ).toHaveLength( 2 );
			expect( getCalls[ 1 ].query.fields ).not.toBe( 'id,note_hash' );
			expect( getCalls[ 1 ].query ).not.toHaveProperty( 'before' );
		} );

		it( 'ignores live updates while it waits for "Try again"', () => {
			client.getNotes();
			getCalls[ 0 ].callback( null, cut( [] ) );
			client.main();
			pinghubCallback( null, { response: { type: 'open' } } );
			getCalls.length = 0;
			const receive = ( message ) =>
				pinghubCallback( null, {
					response: { type: 'message', data: JSON.stringify( message ) },
				} );

			receive( { action: 'push', note_id: 101 } );
			const main = client.main;
			client.main = vi.fn();
			receive( { action: 'push', note_id: 102 } );
			receive( { action: 'push', note_id: 103 } );
			client.main = main;
			client.main();
			expect( getCalls ).toHaveLength( 0 );

			client.retryLoad();
			expect( getCalls ).toHaveLength( 1 );
		} );

		it( 'removes the notes a list check moved out once the cut head has built some', () => {
			seedFirstWindow(); // 100..91
			client.getNotesList();
			getCalls[ 0 ].callback( null, {
				notes: fullPage( 10, 110 ).map( ( { id, note_hash } ) => ( { id, note_hash } ) ),
				last_seen_time: 0,
			} );
			getCalls[ 1 ].callback( null, cut( [ makeNote( 110 ) ] ) );

			// Load-more then pages from the cut, not from below the notes it skipped.
			expect( idsInStore() ).toEqual( [ 110 ] );
		} );

		it( 'asks for a cut head again when the person opens the panel without live updates', () => {
			seedFirstWindow(); // 100..91
			client.isShowing = false;
			const listed = {
				notes: fullPage( 10, 102 ).map( ( { id, note_hash } ) => ( { id, note_hash } ) ),
				last_seen_time: 0,
			};
			client.getNotesList();
			getCalls[ 0 ].callback( null, listed );
			// 101 is never reached.
			getCalls[ 1 ].callback( null, cut( [ makeNote( 102 ) ] ) );
			getCalls.length = 0;

			client.setVisibility( { isShowing: true, isVisible: true } );
			expect( getCalls ).toHaveLength( 1 );
			getCalls[ 0 ].callback( null, listed );
			expect( getCalls ).toHaveLength( 2 );
			expect( getCalls[ 1 ].query ).not.toHaveProperty( 'before' );
		} );

		it( 'asks for a cut head again when the panel opens during a list check', () => {
			seedFirstWindow(); // 100..91
			client.isShowing = false;
			const listed = {
				notes: fullPage( 10, 102 ).map( ( { id, note_hash } ) => ( { id, note_hash } ) ),
				last_seen_time: 0,
			};
			client.getNotesList();
			getCalls[ 0 ].callback( null, listed );
			getCalls[ 1 ].callback( null, cut( [ makeNote( 102 ) ] ) ); // 101 is never reached
			getCalls.length = 0;

			// An automatic check is in flight when the person opens the panel.
			client.getNotesList();
			client.setVisibility( { isShowing: true, isVisible: true } );
			expect( getCalls ).toHaveLength( 1 );
			getCalls[ 0 ].callback( null, listed );
			expect( getCalls ).toHaveLength( 2 );
			expect( getCalls[ 1 ].query ).not.toHaveProperty( 'before' );
		} );

		it( 'takes a head already in flight as the answer to the panel opening', () => {
			seedFirstWindow(); // 100..91
			client.isShowing = false;
			const listed = {
				notes: fullPage( 10, 102 ).map( ( { id, note_hash } ) => ( { id, note_hash } ) ),
				last_seen_time: 0,
			};
			client.getNotesList();
			getCalls[ 0 ].callback( null, listed );
			// The person opens the panel while the head is in flight, and it comes back cut.
			client.setVisibility( { isShowing: true, isVisible: true } );
			expect( getCalls ).toHaveLength( 2 );
			getCalls[ 1 ].callback( null, cut( [ makeNote( 102 ) ] ) );
			client.setVisibility( { isShowing: false, isVisible: true } );
			getCalls.length = 0;

			// The next automatic check finds the same list, and doesn't ask for the head again.
			client.getNotesList();
			getCalls[ 0 ].callback( null, listed );
			expect( getCalls ).toHaveLength( 1 );
		} );

		it( 'ends paging after a complete short head, even when it removed notes', () => {
			seedFirstWindow(); // 100..91
			client.getNotesList();
			getCalls[ 0 ].callback( null, {
				notes: fullPage( 10, 110 ).map( ( { id, note_hash } ) => ( { id, note_hash } ) ),
				last_seen_time: 0,
			} );
			getCalls[ 1 ].callback( null, { notes: fullPage( 3, 110 ), last_seen_time: 0 } );

			expect( client.hasMoreNotes( 'all' ) ).toBe( false );
		} );

		it( 'sends no list check while it waits for "Try again"', () => {
			// A filtered tab puts notes in the store before the list ever loaded.
			store.dispatch( actions.notes.addNotes( fullPage( 3, 300 ) ) );
			client.getNotes();
			getCalls[ 0 ].callback( null, cut( [] ) );
			getCalls.length = 0;

			vi.advanceTimersByTime( 10 * 60 * 1000 );
			// Nor when the person comes back to the browser tab.
			client.refreshNotes();
			expect( getCalls ).toHaveLength( 0 );
			client.retryLoad();
			expect( getCalls ).toHaveLength( 1 );
		} );

		it( 'keeps a note from the same second as the oldest one a cut head returned', () => {
			// 97 shares its second with 98, so it may sit past the stop.
			const tied = { ...makeNote( 97 ), timestamp: makeNote( 98 ).timestamp };
			client.getNotes();
			getCalls[ 0 ].callback( null, {
				notes: fullPage( 10, 100 ).map( ( note ) => ( note.id === 97 ? tied : note ) ),
				last_seen_time: 0,
			} );
			getCalls.length = 0;

			client.getNotes();
			getCalls[ 0 ].callback( null, cut( [ makeNote( 100 ), makeNote( 98 ) ] ) );

			expect( idsInStore() ).not.toContain( 99 );
			expect( idsInStore() ).toContain( 97 );
		} );

		it( 'keeps load-more available after a short older page', () => {
			seedFirstWindow(); // 100..91

			client.loadMore();
			getCalls[ 0 ].callback( null, cut( fullPage( 3, 91 ) ) ); // 91 (anchor), 90, 89
			getCalls.length = 0;

			expect( client.hasMoreNotes( 'all' ) ).toBe( true );
			expect( trackedEvents() ).toEqual( [ { filter: 'all', total: 12, reached_end: false } ] );
			client.loadMore();
			expect( getCalls ).toHaveLength( 1 );
			expect( getCalls[ 0 ].query ).toMatchObject( { before: beforeOf( 89 ) } );
		} );

		it( 'stops asking for an older page that came back with nothing new', () => {
			seedFirstWindow(); // 100..91
			client.subscribed = true;
			client.isShowing = true;

			client.loadMore();
			getCalls[ 0 ].callback( null, cut( [ makeNote( 91 ) ] ) ); // only the anchor
			getCalls.length = 0;

			// Asking again would build the same note again, so nothing asks: not the
			// list, which loads more while `hasMoreNotes` is true, and not a timer.
			expect( client.hasMoreNotes( 'all' ) ).toBe( false );
			client.loadMore();
			vi.advanceTimersByTime( 10 * 60 * 1000 );
			expect( getCalls ).toHaveLength( 0 );
			expect( trackedEvents() ).toEqual( [ { filter: 'all', total: 10, reached_end: false } ] );
			expect( idsInStore() ).toEqual( fullPage( 10, 100 ).map( ( note ) => note.id ) );
		} );

		it( 'keeps load-more available after a short first page on a filtered tab', () => {
			client.setFilter( 'unread' );
			getCalls[ 0 ].callback( null, cut( fullPage( 3, 209 ) ) );
			getCalls.length = 0;

			expect( client.hasMoreNotes( UNREAD_KEY ) ).toBe( true );
			client.loadMore();
			expect( getCalls ).toHaveLength( 1 );
			expect( getCalls[ 0 ].query ).toMatchObject( { unread: 1, before: beforeOf( 207 ) } );
		} );

		it( 'shows "Try again" on a filtered tab whose empty first page leaves nothing to page from', () => {
			client.setFilter( 'unread' );
			getCalls[ 0 ].callback( null, cut( [] ) );

			expect( hasLoadFailed( store.getState(), UNREAD_KEY ) ).toBe( true );
			expect( getFilteredNoteIds( store.getState(), UNREAD_KEY ) ).toBeUndefined();
		} );

		it( 'keeps the notes of a filtered tab that a cut refresh never reached', () => {
			client.setFilter( 'unread' );
			getCalls[ 0 ].callback( null, { notes: fullPage( 5, 209 ), last_seen_time: 0 } ); // 209..205
			getCalls.length = 0;

			// Two new unread notes; the server stopped after them.
			client.refreshFilteredNotes();
			getCalls[ 0 ].callback( null, cut( [ makeNote( 211 ), makeNote( 210 ) ] ) );

			expect( getFilteredNoteIds( store.getState(), UNREAD_KEY ) ).toEqual( [
				211, 210, 209, 208, 207, 206, 205,
			] );
		} );

		it( 'drops the notes of a filtered tab that a cut refresh looked at and left out', () => {
			client.setFilter( 'unread' );
			getCalls[ 0 ].callback( null, { notes: fullPage( 5, 209 ), last_seen_time: 0 } ); // 209..205
			getCalls.length = 0;

			// 209 and 208 were read elsewhere; the server looked at them and left them
			// out, and stopped after 207. 205 sits past the stop.
			client.refreshFilteredNotes();
			getCalls[ 0 ].callback( null, cut( [ makeNote( 207 ), makeNote( 206 ) ] ) );

			expect( getFilteredNoteIds( store.getState(), UNREAD_KEY ) ).toEqual( [ 207, 206, 205 ] );
		} );

		it( 'keeps a filtered tab when a refresh comes back empty', () => {
			client.setFilter( 'unread' );
			getCalls[ 0 ].callback( null, { notes: fullPage( 5, 209 ), last_seen_time: 0 } );
			getCalls.length = 0;

			client.refreshFilteredNotes();
			getCalls[ 0 ].callback( null, cut( [] ) );

			expect( getFilteredNoteIds( store.getState(), UNREAD_KEY ) ).toEqual( [
				209, 208, 207, 206, 205,
			] );
			expect( hasLoadFailed( store.getState(), UNREAD_KEY ) ).toBe( false );
		} );

		it( 'keeps load-more available after a short older page on a filtered tab', () => {
			client.setFilter( 'unread' );
			getCalls[ 0 ].callback( null, { notes: fullPage( 10, 209 ), last_seen_time: 0 } ); // 209..200
			getCalls.length = 0;

			client.loadMore();
			getCalls[ 0 ].callback( null, cut( fullPage( 3, 200 ) ) ); // 200 (anchor), 199, 198
			getCalls.length = 0;

			expect( client.hasMoreNotes( UNREAD_KEY ) ).toBe( true );
			expect( trackedEvents() ).toEqual( [ { filter: 'unread', total: 12, reached_end: false } ] );
			client.loadMore();
			expect( getCalls[ 0 ].query ).toMatchObject( { before: beforeOf( 198 ) } );
		} );

		it( 'stops asking a filtered tab for an older page that came back with nothing new', () => {
			client.setFilter( 'unread' );
			client.isShowing = true;
			getCalls[ 0 ].callback( null, { notes: fullPage( 10, 209 ), last_seen_time: 0 } );
			getCalls.length = 0;

			client.loadMore();
			getCalls[ 0 ].callback( null, cut( [ makeNote( 200 ) ] ) );
			getCalls.length = 0;

			expect( client.hasMoreNotes( UNREAD_KEY ) ).toBe( false );
			client.loadMore();
			vi.advanceTimersByTime( 10 * 60 * 1000 );
			// The All list never loaded here, so its polling runs; it never pages.
			expect( getCalls.filter( ( call ) => call.query.before ) ).toHaveLength( 0 );
			expect( trackedEvents() ).toEqual( [ { filter: 'unread', total: 10, reached_end: false } ] );
		} );

		it( 'shows "Try again" on a filtered tab that was empty when a refresh comes back empty', () => {
			client.setFilter( 'unread' );
			getCalls[ 0 ].callback( null, { notes: [], last_seen_time: 0 } );
			getCalls.length = 0;

			client.refreshFilteredNotes();
			getCalls[ 0 ].callback( null, cut( [] ) );

			expect( hasLoadFailed( store.getState(), UNREAD_KEY ) ).toBe( true );
			expect( client.hasMoreNotes( UNREAD_KEY ) ).toBe( false );
		} );

		it( 'keeps a filtered note from the same second as the oldest one a cut refresh returned', () => {
			client.setFilter( 'unread' );
			const tied = { ...makeNote( 206 ), timestamp: makeNote( 207 ).timestamp };
			getCalls[ 0 ].callback( null, {
				notes: fullPage( 5, 209 ).map( ( note ) => ( note.id === 206 ? tied : note ) ),
				last_seen_time: 0,
			} );
			getCalls.length = 0;

			client.refreshFilteredNotes();
			getCalls[ 0 ].callback( null, cut( [ makeNote( 208 ), makeNote( 207 ) ] ) );

			expect( getFilteredNoteIds( store.getState(), UNREAD_KEY ) ).toEqual( [
				208, 207, 206, 205,
			] );
		} );

		it( 'stalls the tab that asked for the older page, even after a switch to another tab', () => {
			client.setFilter( 'unread' );
			getCalls[ 0 ].callback( null, { notes: fullPage( 10, 209 ), last_seen_time: 0 } );
			getCalls.length = 0;

			client.loadMore();
			client.setFilter( 'all' );
			getCalls[ 0 ].callback( null, cut( [ makeNote( 200 ) ] ) );

			expect( client.hasMoreNotes( UNREAD_KEY ) ).toBe( false );
			expect( getFilteredNoteIds( store.getState(), UNREAD_KEY ) ).toEqual(
				fullPage( 10, 209 ).map( ( note ) => note.id )
			);
		} );

		it( 'lets a stalled tab try once more when the person switches to it or opens the panel', () => {
			seedFirstWindow(); // 100..91
			client.loadMore();
			getCalls[ 0 ].callback( null, cut( [ makeNote( 91 ) ] ) );
			getCalls.length = 0;
			expect( client.hasMoreNotes( 'all' ) ).toBe( false );

			client.setFilter( 'unread' );
			client.setFilter( 'all' );
			expect( client.hasMoreNotes( 'all' ) ).toBe( true );
			client.loadMore();
			// The other request is the Unread tab's own refresh.
			const older = getCalls.filter( ( call ) => call.query.before );
			expect( older ).toHaveLength( 1 );
			older[ 0 ].callback( null, cut( [ makeNote( 91 ) ] ) );
			expect( client.hasMoreNotes( 'all' ) ).toBe( false );

			client.setVisibility( { isShowing: true, isVisible: true } );
			expect( client.hasMoreNotes( 'all' ) ).toBe( true );
		} );
	} );

	describe( 'polling window', () => {
		// Load-more pages with `before`; the poll/refresh must keep requesting a small
		// fixed head window instead of growing to cover everything paged in (which
		// ballooned the request to number=100 with no `before`).
		it( 'keeps the poll window fixed after paging many notes in', () => {
			seedFirstWindow(); // ids 100..91

			// Page two more windows in (ids 90..71), growing the loaded list to 30.
			client.loadMore();
			getCalls[ 0 ].callback( null, { notes: fullPage( 20, 90 ), last_seen_time: 0 } );
			getCalls.length = 0;

			client.getNotesList();
			expect( getCalls ).toHaveLength( 1 );
			// Small fixed window, not the 30 (or eventual 100) notes loaded.
			expect( getCalls[ 0 ].query.number ).toBe( 10 );
			expect( getCalls[ 0 ].query ).not.toHaveProperty( 'before' );
		} );

		it( 'does not prune older paged-in notes when the poll only returns the head', () => {
			seedFirstWindow(); // ids 100..91
			client.loadMore();
			getCalls[ 0 ].callback( null, { notes: fullPage( 20, 90 ), last_seen_time: 0 } ); // 90..71
			getCalls.length = 0;

			// A poll returns only the authoritative top window (ids 100..91).
			client.getNotesList();
			getCalls[ 0 ].callback( null, { notes: fullPage( 10, 100 ), last_seen_time: 0 } );

			// The older paged-in notes are outside the head window, not deleted.
			const ids = getAllNotes( store.getState() ).map( ( note ) => note.id );
			expect( ids ).toContain( 71 );
			expect( ids ).toContain( 90 );
		} );

		it( 'still prunes a note dropped from within the head window', () => {
			seedFirstWindow(); // ids 100..91

			// The poll's top window no longer includes 95 (read/deleted elsewhere); the
			// freed slot is filled by an older note (90), so 95 fell out of the head.
			client.getNotesList();
			const polled = [ 100, 99, 98, 97, 96, 94, 93, 92, 91, 90 ].map( makeNote );
			getCalls[ 0 ].callback( null, { notes: polled, last_seen_time: 0 } );
			// It's removed once the head it asked for is back.
			getCalls[ 1 ].callback( null, { notes: polled, last_seen_time: 0 } );

			const ids = getAllNotes( store.getState() ).map( ( note ) => note.id );
			expect( ids ).not.toContain( 95 );
		} );
	} );

	describe( 'server-side (unread) filtering', () => {
		it( 'sends unread=1 to the server and adds the returned notes', () => {
			client.setFilter( 'unread' );

			expect( getCalls ).toHaveLength( 1 );
			expect( getCalls[ 0 ].query ).toMatchObject( { unread: 1, number: 10 } );

			getCalls[ 0 ].callback( null, { notes: [ makeNote( 101 ) ], last_seen_time: 0 } );

			const ids = getAllNotes( store.getState() ).map( ( note ) => note.id );
			expect( ids ).toContain( 101 );
		} );

		it( 'stops paginating when the server returns a short page (empty Unread case)', () => {
			client.setFilter( 'unread' );
			// A short page (fewer than `number`) means the server is exhausted.
			getCalls[ 0 ].callback( null, { notes: [], last_seen_time: 0 } );

			expect( client.filteredHasMore[ UNREAD_KEY ] ).toBe( false );

			getCalls.length = 0;
			client.loadMore();
			// No further request once the server is exhausted.
			expect( getCalls ).toHaveLength( 0 );
		} );

		it( 'pages older unread notes in with a before cursor while the server has more', () => {
			client.setFilter( 'unread' );
			// A full first window (newest-first, oldest id 200) implies more may exist.
			getCalls[ 0 ].callback( null, { notes: fullPage( 10, 209 ), last_seen_time: 0 } );

			expect( client.filteredHasMore[ UNREAD_KEY ] ).toBe( true );

			getCalls.length = 0;
			client.loadMore();
			expect( getCalls ).toHaveLength( 1 );
			// Load-more pages a fixed increment older than the oldest loaded note —
			// not a re-request of the whole grown window.
			expect( getCalls[ 0 ].query ).toMatchObject( {
				unread: 1,
				number: 10,
				before: Math.floor( Date.parse( makeNote( 200 ).timestamp ) / 1000 ),
			} );
		} );

		it( 'de-dupes an older unread page that echoes an already-loaded id', () => {
			client.setFilter( 'unread' );
			getCalls[ 0 ].callback( null, { notes: fullPage( 10, 209 ), last_seen_time: 0 } ); // 209..200
			getCalls.length = 0;

			client.loadMore();
			// The server's inclusive `before` echoes the anchor (200) back alongside
			// genuinely older notes (199..191).
			getCalls[ 0 ].callback( null, { notes: fullPage( 10, 200 ), last_seen_time: 0 } );

			// Only the nine genuinely-older ids are appended; the anchor isn't duped.
			expect( getFilteredNoteIds( store.getState(), UNREAD_KEY ) ).toHaveLength( 19 );
		} );

		it( 'replaces the unread id list with the response, leaving the shared store intact', () => {
			// A note already cached (e.g. read on another device since it was loaded).
			store.dispatch( actions.notes.addNotes( [ makeNote( 500 ) ] ) );

			client.setFilter( 'unread' );
			getCalls[ 0 ].callback( null, { notes: [ makeNote( 501 ) ], last_seen_time: 0 } );

			// The Unread view follows the server's id list, so 500 drops out of it…
			expect( getFilteredNoteIds( store.getState(), UNREAD_KEY ) ).toEqual( [ 501 ] );
			// …but the shared store is untouched, so the "All" view keeps both notes.
			const allIds = getAllNotes( store.getState() ).map( ( note ) => note.id );
			expect( allIds ).toEqual( expect.arrayContaining( [ 500, 501 ] ) );
		} );

		// Switching tabs keeps each tab's cached list so a revisit shows its last
		// result instead of a loader; the list is refreshed, not cleared.
		it( 'keeps the unread id list cached when the filter changes', () => {
			client.setFilter( 'unread' );
			getCalls[ 0 ].callback( null, { notes: [ makeNote( 700 ) ], last_seen_time: 0 } );
			expect( getFilteredNoteIds( store.getState(), UNREAD_KEY ) ).toEqual( [ 700 ] );

			client.setFilter( 'all' ); // switch back to "All"
			expect( getFilteredNoteIds( store.getState(), UNREAD_KEY ) ).toEqual( [ 700 ] );
		} );

		// A filtered fetch must never remove notes from the shared store, so the
		// "All" view's count can't drop after a visit to the Unread tab.
		it( 'never removes notes from the shared store on a filtered fetch', () => {
			const all = Array.from( { length: 100 }, ( _, i ) => makeNote( 1000 + i ) );
			store.dispatch( actions.notes.addNotes( all ) );
			const before = getAllNotes( store.getState() ).length;

			client.setFilter( 'unread' );
			// The unread response is a subset of what's already cached.
			getCalls[ 0 ].callback( null, {
				notes: [ makeNote( 1000 ), makeNote( 1001 ) ],
				last_seen_time: 0,
			} );

			expect( getAllNotes( store.getState() ).length ).toBe( before );
		} );

		// The note list reads hasMoreNotes during render — before its effect calls
		// setFilter — so it must answer for the tab it passes, not the client's own
		// (lagging) filterName. A wrong answer there stalls DataViews' infinite
		// scroll for good, so load-more dies after a tab switch.
		it( 'reports hasMoreNotes for the requested tab, not the active one', () => {
			client.setFilter( 'unread' );
			getCalls[ 0 ].callback( null, { notes: fullPage( 10, 209 ), last_seen_time: 0 } );
			expect( client.filteredHasMore[ UNREAD_KEY ] ).toBe( true );

			// The client still points at a not-yet-loaded tab (the render-before-effect
			// window right after a switch). hasMoreNotes must key off its argument.
			client.filterName = 'comments';
			client.filter = { type: 'comment' };
			expect( client.hasMoreNotes( 'unread' ) ).toBe( true );
			expect( client.hasMoreNotes( 'comments' ) ).toBe( false );
		} );

		it( 'pages older unread notes in additively and stops when exhausted', () => {
			client.setFilter( 'unread' );
			getCalls[ 0 ].callback( null, { notes: fullPage( 10, 209 ), last_seen_time: 0 } ); // 209..200
			expect( getFilteredNoteIds( store.getState(), UNREAD_KEY ) ).toHaveLength( 10 );
			expect( client.filteredHasMore[ UNREAD_KEY ] ).toBe( true );

			// Page 2: a fixed increment older than the oldest loaded note (200).
			getCalls.length = 0;
			client.loadMore();
			expect( getCalls[ 0 ].query ).toMatchObject( {
				unread: 1,
				number: 10,
				before: Math.floor( Date.parse( makeNote( 200 ).timestamp ) / 1000 ),
			} );
			getCalls[ 0 ].callback( null, { notes: fullPage( 10, 199 ), last_seen_time: 0 } ); // 199..190
			expect( getFilteredNoteIds( store.getState(), UNREAD_KEY ) ).toHaveLength( 20 );
			expect( client.filteredHasMore[ UNREAD_KEY ] ).toBe( true );

			// Page 3: older than the new oldest (190); a short page means exhausted.
			getCalls.length = 0;
			client.loadMore();
			expect( getCalls[ 0 ].query ).toMatchObject( {
				unread: 1,
				number: 10,
				before: Math.floor( Date.parse( makeNote( 190 ).timestamp ) / 1000 ),
			} );
			getCalls[ 0 ].callback( null, { notes: fullPage( 5, 189 ), last_seen_time: 0 } ); // 189..185
			expect( getFilteredNoteIds( store.getState(), UNREAD_KEY ) ).toHaveLength( 25 );
			expect( client.filteredHasMore[ UNREAD_KEY ] ).toBe( false );

			// No more pages: load-more is a no-op.
			getCalls.length = 0;
			client.loadMore();
			expect( getCalls ).toHaveLength( 0 );
		} );

		// Reaching the cap with a full page must clear `filteredHasMore`, or the next
		// load-more fires a zero-count request (number = max_limit - 100).
		it( 'stops filtered paging at the cap without a zero-count request', () => {
			// Ids run from TOP_ID down to 10, so a full window lands exactly on the cap.
			const TOP_ID = MAX_LIMIT + 9;
			client.setFilter( 'unread' );
			getCalls[ 0 ].callback( null, { notes: fullPage( 10, TOP_ID ), last_seen_time: 0 } );

			// Page in full older pages (10 at a time) until the list reaches max_limit.
			for ( let loaded = 10; loaded < MAX_LIMIT; loaded += 10 ) {
				getCalls.length = 0;
				client.loadMore();
				getCalls[ 0 ].callback( null, {
					notes: fullPage( 10, TOP_ID - loaded ),
					last_seen_time: 0,
				} );
			}

			expect( getFilteredNoteIds( store.getState(), UNREAD_KEY ) ).toHaveLength( MAX_LIMIT );
			expect( client.filteredHasMore[ UNREAD_KEY ] ).toBe( false );

			// At the cap, load-more must not fire another request.
			getCalls.length = 0;
			client.loadMore();
			expect( getCalls ).toHaveLength( 0 );
		} );

		// Regression: a load-more response that lands after the user switched away
		// and back must be applied to its tab's list, not dropped — else the fetched
		// notes are lost and the tab is stuck missing them.
		it( 'applies an unread load-more response that lands after a switch away and back', () => {
			client.setFilter( 'unread' );
			getCalls[ 0 ].callback( null, { notes: fullPage( 10, 209 ), last_seen_time: 0 } ); // 209..200
			expect( getFilteredNoteIds( store.getState(), UNREAD_KEY ) ).toHaveLength( 10 );

			// Start a load-more; capture its still-pending callback.
			getCalls.length = 0;
			client.loadMore();
			const lateCallback = getCalls[ 0 ].callback;

			// User switches to All and back to Unread before it resolves; the
			// re-selection's own fetch is skipped because this request holds the lock.
			client.setFilter( 'all' );
			client.setFilter( 'unread' );

			// The older page lands: its notes are appended to the unread list.
			lateCallback( null, { notes: fullPage( 10, 199 ), last_seen_time: 0 } ); // 199..190
			expect( getFilteredNoteIds( store.getState(), UNREAD_KEY ) ).toHaveLength( 20 );
		} );

		// A response that lands while a different tab is active is cached under its
		// own tab, and the now-active tab's skipped fetch is kicked off.
		it( 'caches a late response for its tab and fetches the newly-active tab', () => {
			client.setFilter( 'unread' );
			const unreadCallback = getCalls[ 0 ].callback; // unread fetch in flight

			// Switch to Comments before unread resolves; its fetch is skipped (locked).
			client.setFilter( 'comments' );

			getCalls.length = 0;
			unreadCallback( null, { notes: fullPage( 5, 300 ), last_seen_time: 0 } );
			// Unread's notes are cached under 'unread'…
			expect( getFilteredNoteIds( store.getState(), 'unread' ) ).toHaveLength( 5 );
			// …and Comments' skipped fetch is now issued.
			const commentsCall = getCalls.find( ( call ) => call.query.type === 'comment' );
			expect( commentsCall ).toBeTruthy();
			commentsCall.callback( null, { notes: [ makeNote( 400 ) ], last_seen_time: 0 } );
			expect( getFilteredNoteIds( store.getState(), 'comments' ) ).toHaveLength( 1 );
		} );

		// A new note arriving via the polling/push path (getNotes) while a filter is
		// active should refresh the filtered id list so the view picks it up live.
		it( 'refreshes the unread list when new notes arrive via the polling path', () => {
			client.setFilter( 'unread' );
			getCalls[ 0 ].callback( null, { notes: [ makeNote( 900 ) ], last_seen_time: 0 } );
			expect( getFilteredNoteIds( store.getState(), UNREAD_KEY ) ).toEqual( [ 900 ] );

			// The polling/push path fetches the unfiltered list (no `unread` param).
			getCalls.length = 0;
			client.getNotes();
			const pollCall = getCalls.find( ( call ) => call.query.unread === undefined );
			expect( pollCall ).toBeTruthy();

			// Its response includes a newly-arrived note and triggers a fresh filtered
			// fetch, which updates the unread list to include it.
			pollCall.callback( null, { notes: [ makeNote( 900 ), makeNote( 901 ) ], last_seen_time: 0 } );
			const refreshCall = getCalls.find( ( call ) => call.query.unread );
			expect( refreshCall ).toBeTruthy();
			refreshCall.callback( null, {
				notes: [ makeNote( 900 ), makeNote( 901 ) ],
				last_seen_time: 0,
			} );

			expect( getFilteredNoteIds( store.getState(), UNREAD_KEY ) ).toEqual( [ 900, 901 ] );
		} );

		// Polling's getNotesList() prunes against the unfiltered window. While a
		// filter is active it must not drop a note that fell out of that window —
		// the Unread view still resolves it through the shared store.
		it( 'does not prune the shared store via getNotesList while a filter is active', () => {
			// Seed the polling window: 100 and 99 are in this.noteList and the store.
			client.getNotes();
			getCalls[ 0 ].callback( null, {
				notes: [ makeNote( 100 ), makeNote( 99 ) ],
				last_seen_time: 0,
			} );
			getCalls.length = 0;

			// A filter is active (e.g. the Unread tab).
			client.filter = { unread: 1 };

			// Polling sees 99 has dropped out of the unfiltered top window.
			client.getNotesList();
			getCalls[ 0 ].callback( null, { notes: [ makeNote( 100 ) ], last_seen_time: 0 } );

			// 99 stays in the store so the Unread view can still resolve it.
			expect( getAllNotes( store.getState() ).map( ( note ) => note.id ) ).toContain( 99 );
		} );

		// The filtered refresh/poll must keep a small fixed window too, instead of
		// growing to cover everything paged into the Unread tab.
		it( 'keeps the filtered poll window fixed after paging unread notes in', () => {
			client.setFilter( 'unread' );
			getCalls[ 0 ].callback( null, { notes: fullPage( 10, 209 ), last_seen_time: 0 } ); // 209..200
			getCalls.length = 0;
			client.loadMore();
			getCalls[ 0 ].callback( null, { notes: fullPage( 10, 199 ), last_seen_time: 0 } ); // 199..190
			getCalls.length = 0;

			// A poll-driven refresh (no `before`) requests the small fixed window, not
			// the 20 unread notes loaded.
			client.getFilteredNotes();
			expect( getCalls ).toHaveLength( 1 );
			expect( getCalls[ 0 ].query.number ).toBe( 10 );
			expect( getCalls[ 0 ].query ).not.toHaveProperty( 'before' );
			expect( getCalls[ 0 ].query.unread ).toBe( 1 );
		} );

		it( 'keeps older paged-in unread notes on a head-only refresh', () => {
			client.setFilter( 'unread' );
			getCalls[ 0 ].callback( null, { notes: fullPage( 10, 209 ), last_seen_time: 0 } ); // 209..200
			getCalls.length = 0;
			client.loadMore();
			getCalls[ 0 ].callback( null, { notes: fullPage( 10, 199 ), last_seen_time: 0 } ); // 199..190
			expect( getFilteredNoteIds( store.getState(), UNREAD_KEY ) ).toHaveLength( 20 );
			getCalls.length = 0;

			// The refresh returns only the head window (209..200); the older paged-in
			// ids (199..190) are outside it and must survive.
			client.getFilteredNotes();
			getCalls[ 0 ].callback( null, { notes: fullPage( 10, 209 ), last_seen_time: 0 } );

			const unread = getFilteredNoteIds( store.getState(), UNREAD_KEY );
			expect( unread ).toHaveLength( 20 );
			expect( unread ).toContain( 209 ); // head kept
			expect( unread ).toContain( 190 ); // older paged-in id kept
		} );
	} );

	describe( 'refreshing the filtered tab after a change made here', () => {
		const unreadCalls = () => getCalls.filter( ( call ) => call.query.unread );

		it( 'fetches straight away when no filtered fetch is in flight', () => {
			client.setFilter( 'unread' );
			getCalls[ 0 ].callback( null, { notes: [ makeNote( 900 ) ], last_seen_time: 0 } );
			getCalls.length = 0;

			client.refreshFilteredNotes();

			expect( unreadCalls() ).toHaveLength( 1 );
		} );

		it( 'runs once the fetch in flight is done instead of being dropped', () => {
			client.setFilter( 'unread' );
			const inFlight = getCalls[ 0 ];
			getCalls.length = 0;

			client.refreshFilteredNotes();
			client.refreshFilteredNotes();
			expect( unreadCalls() ).toHaveLength( 0 );

			inFlight.callback( null, { notes: [ makeNote( 900 ) ], last_seen_time: 0 } );
			expect( unreadCalls() ).toHaveLength( 1 );

			// The refresh's own answer does not ask for another one.
			unreadCalls()[ 0 ].callback( null, {
				notes: [ makeNote( 901 ), makeNote( 900 ) ],
				last_seen_time: 0,
			} );
			expect( unreadCalls() ).toHaveLength( 1 );
			expect( getFilteredNoteIds( store.getState(), UNREAD_KEY ) ).toEqual( [ 901, 900 ] );
		} );

		it( 'runs after a fetch in flight fails', () => {
			client.setFilter( 'unread' );
			const inFlight = getCalls[ 0 ];
			getCalls.length = 0;

			client.refreshFilteredNotes();
			inFlight.callback( { status: 500 } );

			expect( unreadCalls() ).toHaveLength( 1 );
		} );

		it( 'is dropped when the tab is no longer filtered', () => {
			client.setFilter( 'unread' );
			const inFlight = getCalls[ 0 ];
			getCalls.length = 0;

			client.refreshFilteredNotes();
			client.setFilter( 'all' );
			inFlight.callback( null, { notes: [ makeNote( 900 ) ], last_seen_time: 0 } );
			expect( unreadCalls() ).toHaveLength( 0 );

			// Coming back fetches once, with no refresh left over.
			client.setFilter( 'unread' );
			unreadCalls()[ 0 ].callback( null, { notes: [ makeNote( 900 ) ], last_seen_time: 0 } );
			expect( unreadCalls() ).toHaveLength( 1 );
		} );

		it( 'waits for the page to be visible again when it was hidden in the meantime', () => {
			client.subscribed = true;
			client.setFilter( 'unread' );
			const inFlight = getCalls[ 0 ];
			getCalls.length = 0;

			client.refreshFilteredNotes();
			client.setVisibility( { isShowing: true, isVisible: false } );
			inFlight.callback( null, { notes: [ makeNote( 900 ) ], last_seen_time: 0 } );
			expect( unreadCalls() ).toHaveLength( 0 );

			client.setVisibility( { isShowing: true, isVisible: true } );
			expect( unreadCalls() ).toHaveLength( 1 );

			// The refresh's own answer does not ask for another one.
			unreadCalls()[ 0 ].callback( null, { notes: [ makeNote( 900 ) ], last_seen_time: 0 } );
			expect( unreadCalls() ).toHaveLength( 1 );
		} );
	} );

	describe( 'loading state', () => {
		// Regression: with the fixed head window, paging older notes must still flip
		// the loading state on, so the UI shows its load-more indicator.
		it( 'flips loading on while paging older notes and off when the page lands', () => {
			seedFirstWindow(); // 10 notes loaded; settles loading to false
			expect( getIsLoading( store.getState() ) ).toBe( false );

			client.loadMore();
			expect( getIsLoading( store.getState() ) ).toBe( true );

			getCalls[ 0 ].callback( null, { notes: fullPage( 10, 90 ), last_seen_time: 0 } );
			expect( getIsLoading( store.getState() ) ).toBe( false );
		} );

		// A steady-state poll (no `before`, a full window already loaded) must not
		// flash the loading state.
		it( 'stays silent on a steady-state refresh once a full window is loaded', () => {
			seedFirstWindow(); // 10 notes loaded, loading false
			client.getNotes();
			expect( getIsLoading( store.getState() ) ).toBe( false );
		} );

		// The filtered (Unread) tab gets the same load-more indicator as the others.
		it( 'flips loading on while paging older unread notes', () => {
			client.setFilter( 'unread' );
			getCalls[ 0 ].callback( null, { notes: fullPage( 10, 209 ), last_seen_time: 0 } );
			getCalls.length = 0;
			expect( getIsLoading( store.getState() ) ).toBe( false );

			client.loadMore();
			expect( getIsLoading( store.getState() ) ).toBe( true );

			getCalls[ 0 ].callback( null, { notes: fullPage( 10, 199 ), last_seen_time: 0 } );
			expect( getIsLoading( store.getState() ) ).toBe( false );
		} );

		// Regression: clearing the loading state before the unread ids land makes
		// the list render an empty frame between "loaded" and the ids ("small
		// loading → empty → list"). Loading must clear only once the ids are set.
		it( 'sets the unread ids before clearing the loading state', () => {
			client.setFilter( 'unread' );
			expect( getIsLoading( store.getState() ) ).toBe( true );

			const frames = [];
			const unsubscribe = store.subscribe( () =>
				frames.push( {
					isLoading: getIsLoading( store.getState() ),
					unreadCount: ( getFilteredNoteIds( store.getState(), UNREAD_KEY ) ?? [] ).length,
				} )
			);
			getCalls[ 0 ].callback( null, { notes: fullPage( 10, 50 ), last_seen_time: 0 } );
			unsubscribe();

			// No frame may show "done loading" over a still-empty list.
			expect( frames.some( ( f ) => ! f.isLoading && f.unreadCount === 0 ) ).toBe( false );
			expect( getIsLoading( store.getState() ) ).toBe( false );
			expect( getFilteredNoteIds( store.getState(), UNREAD_KEY ) ).toHaveLength( 10 );
		} );

		// Regression: the always-running unfiltered poll shares the global loading
		// flag. When it lands while a filtered (Unread) fetch is still in flight, it
		// clears the shared flag — but the filtered loading state must hold its
		// filter, or the Unread tab flashes its empty message before the ids land.
		it( 'keeps the filtered loading state set when a background poll lands mid-fetch', () => {
			// A full head window is already loaded, so the poll stays silent on start
			// yet still clears the shared loading flag when it lands.
			store.dispatch( actions.notes.addNotes( fullPage( 10, 100 ) ) );
			client.noteList = fullPage( 10, 100 ).map( ( { id, note_hash } ) => ( { id, note_hash } ) );

			client.setFilter( 'unread' ); // filtered fetch A in flight
			expect( getFilteredLoading( store.getState() ) ).toBe( 'unread' );
			getCalls.length = 0;

			client.getNotes(); // background poll B
			getCalls[ 0 ].callback( null, { notes: fullPage( 10, 100 ), last_seen_time: 0 } );

			// B cleared the shared flag, but A is still in flight — the filter holds.
			expect( getIsLoading( store.getState() ) ).toBe( false );
			expect( getFilteredLoading( store.getState() ) ).toBe( 'unread' );
			expect( client.gettingFilteredNotes ).toBe( true );
		} );
	} );

	describe( 'a first load that fails', () => {
		const SERVER_ERROR = { status: 504 };

		it( 'shows an error on the All tab instead of loading forever', () => {
			client.getNotes();
			expect( getIsLoading( store.getState() ) ).toBe( true );

			getCalls[ 0 ].callback( SERVER_ERROR );

			expect( getIsLoading( store.getState() ) ).toBe( false );
			expect( hasLoadFailed( store.getState(), 'all' ) ).toBe( true );
			expect( hasLoadFailed( store.getState(), UNREAD_KEY ) ).toBe( false );
		} );

		it( 'keeps the notes and ends the loading state when a refresh fails after the list loaded', () => {
			// A short list, so each refresh shows the loading state.
			client.getNotes();
			getCalls[ 0 ].callback( null, { notes: fullPage( 3, 100 ), last_seen_time: 0 } );
			getCalls.length = 0;

			client.getNotes();
			expect( getIsLoading( store.getState() ) ).toBe( true );
			getCalls[ 0 ].callback( SERVER_ERROR );

			expect( getIsLoading( store.getState() ) ).toBe( false );
			expect( hasLoadFailed( store.getState(), 'all' ) ).toBe( false );
			expect( getAllNotes( store.getState() ) ).toHaveLength( 3 );
		} );

		it( 'keeps the error up while the timer retries, and clears it once a retry succeeds', () => {
			client.getNotes();
			getCalls[ 0 ].callback( SERVER_ERROR );
			getCalls.length = 0;

			// The first failure backs off for 60 s.
			vi.advanceTimersByTime( 60000 );
			expect( getCalls ).toHaveLength( 1 );
			expect( hasLoadFailed( store.getState(), 'all' ) ).toBe( true );

			getCalls[ 0 ].callback( null, { notes: fullPage( 10, 100 ), last_seen_time: 0 } );
			expect( hasLoadFailed( store.getState(), 'all' ) ).toBe( false );
			expect( getIsLoading( store.getState() ) ).toBe( false );
		} );

		it( 'sends one request when the person tries again, and none while it is in flight', () => {
			client.getNotes();
			getCalls[ 0 ].callback( SERVER_ERROR );
			getCalls.length = 0;

			client.retryLoad();
			expect( getCalls ).toHaveLength( 1 );
			expect( getCalls[ 0 ].query ).not.toHaveProperty( 'before' );
			expect( getIsLoading( store.getState() ) ).toBe( true );
			expect( hasLoadFailed( store.getState(), 'all' ) ).toBe( true );

			client.retryLoad();
			expect( getCalls ).toHaveLength( 1 );

			getCalls[ 0 ].callback( SERVER_ERROR );
			expect( getIsLoading( store.getState() ) ).toBe( false );
			expect( hasLoadFailed( store.getState(), 'all' ) ).toBe( true );
		} );

		it( 'ends a retry that a poll answers, when other tabs put notes in the store', () => {
			client.getNotes();
			getCalls[ 0 ].callback( SERVER_ERROR );
			getCalls.length = 0;
			// The Comments tab loaded, so the timer polls the id list rather than the list.
			store.dispatch( actions.notes.addNotes( fullPage( 10, 100 ) ) );
			client.getNotesList();

			client.retryLoad();
			// The poll holds the lock, so trying again waits for its answer.
			expect( getCalls ).toHaveLength( 1 );
			expect( getIsLoading( store.getState() ) ).toBe( true );

			getCalls[ 0 ].callback( SERVER_ERROR );
			expect( getIsLoading( store.getState() ) ).toBe( false );
			expect( hasLoadFailed( store.getState(), 'all' ) ).toBe( true );
		} );

		it( 'does not page older notes before the list has loaded', () => {
			client.getNotes();
			getCalls[ 0 ].callback( SERVER_ERROR );
			getCalls.length = 0;
			// The Comments tab loaded, but those notes aren't the list.
			store.dispatch( actions.notes.addNotes( fullPage( 10, 100 ) ) );

			client.loadMore();

			expect( getCalls ).toHaveLength( 0 );
		} );

		it( 'keeps retrying on the timer while live updates are connected, until the list loads', () => {
			pinghubCallback( null, { response: { type: 'open' } } );
			client.getNotes();
			getCalls[ 0 ].callback( SERVER_ERROR );
			getCalls.length = 0;

			vi.advanceTimersByTime( 60000 );
			expect( getCalls ).toHaveLength( 1 );

			getCalls[ 0 ].callback( null, { notes: fullPage( 10, 100 ), last_seen_time: 0 } );
			getCalls.length = 0;

			// Loaded: live updates take over from the timer.
			vi.advanceTimersByTime( 180000 );
			expect( getCalls ).toHaveLength( 0 );
		} );

		it( 'shows an error on a filtered tab whose first fetch fails, and not on the All tab', () => {
			seedFirstWindow();
			client.setFilter( 'unread' );

			getCalls[ 0 ].callback( SERVER_ERROR );

			expect( hasLoadFailed( store.getState(), UNREAD_KEY ) ).toBe( true );
			expect( hasLoadFailed( store.getState(), 'all' ) ).toBe( false );
			expect( getFilteredLoading( store.getState() ) ).toBe( null );
		} );

		it( 'keeps a filtered tab’s notes when a refresh of it fails', () => {
			client.setFilter( 'unread' );
			getCalls[ 0 ].callback( null, { notes: fullPage( 3, 50 ), last_seen_time: 0 } );
			getCalls.length = 0;

			client.getFilteredNotes();
			getCalls[ 0 ].callback( SERVER_ERROR );

			expect( hasLoadFailed( store.getState(), UNREAD_KEY ) ).toBe( false );
			expect( getFilteredNoteIds( store.getState(), UNREAD_KEY ) ).toHaveLength( 3 );
		} );

		it( 'fetches the failed filtered tab once when the person tries again', () => {
			client.setFilter( 'unread' );
			getCalls[ 0 ].callback( SERVER_ERROR );
			getCalls.length = 0;

			client.retryLoad( UNREAD_KEY );
			expect( getCalls ).toHaveLength( 1 );
			expect( getCalls[ 0 ].query ).toMatchObject( { unread: 1 } );
			expect( getFilteredLoading( store.getState() ) ).toBe( UNREAD_KEY );

			getCalls[ 0 ].callback( null, { notes: fullPage( 3, 50 ), last_seen_time: 0 } );
			expect( hasLoadFailed( store.getState(), UNREAD_KEY ) ).toBe( false );
			expect( getFilteredNoteIds( store.getState(), UNREAD_KEY ) ).toHaveLength( 3 );
		} );
		it( 'tries again on the tab that was pressed, after another surface made All active', () => {
			seedFirstWindow();
			client.setFilter( 'unread' );
			getCalls[ 0 ].callback( SERVER_ERROR );
			getCalls.length = 0;
			// The panel opened over the full page, on the All tab.
			client.setFilter( 'all' );

			client.retryLoad( UNREAD_KEY );

			expect( getCalls ).toHaveLength( 1 );
			expect( getCalls[ 0 ].query ).toMatchObject( { unread: 1 } );
			expect( getFilteredLoading( store.getState() ) ).toBe( UNREAD_KEY );
			getCalls[ 0 ].callback( null, { notes: fullPage( 3, 50 ), last_seen_time: 0 } );
			expect( hasLoadFailed( store.getState(), UNREAD_KEY ) ).toBe( false );
		} );

		it( 'tries again on the All tab while a filtered tab is active', () => {
			client.getNotes();
			getCalls[ 0 ].callback( SERVER_ERROR );
			getCalls.length = 0;
			client.setFilter( 'unread' );
			getCalls[ 0 ].callback( null, { notes: fullPage( 3, 50 ), last_seen_time: 0 } );
			getCalls.length = 0;

			client.retryLoad( 'all' );

			expect( getCalls ).toHaveLength( 1 );
			expect( getCalls[ 0 ].query ).not.toHaveProperty( 'unread' );
			getCalls[ 0 ].callback( null, { notes: fullPage( 10, 100 ), last_seen_time: 0 } );
			expect( hasLoadFailed( store.getState(), 'all' ) ).toBe( false );
		} );

		it( 'keeps a filtered tab’s error when the All list loads', () => {
			seedFirstWindow();
			client.setFilter( 'unread' );
			getCalls[ 0 ].callback( SERVER_ERROR );
			getCalls.length = 0;

			client.getNotes();
			getCalls[ 0 ].callback( null, { notes: fullPage( 10, 100 ), last_seen_time: 0 } );

			expect( hasLoadFailed( store.getState(), UNREAD_KEY ) ).toBe( true );
		} );

		it( 'keeps retrying with live updates connected when other tabs put notes in the store', () => {
			pinghubCallback( null, { response: { type: 'open' } } );
			client.getNotes();
			getCalls[ 0 ].callback( SERVER_ERROR );
			getCalls.length = 0;
			// The Comments tab loaded, but those notes aren't the list.
			store.dispatch( actions.notes.addNotes( fullPage( 10, 100 ) ) );

			vi.advanceTimersByTime( 60000 );
			expect( getCalls ).toHaveLength( 1 );

			getCalls[ 0 ].callback( SERVER_ERROR );
			getCalls.length = 0;
			vi.advanceTimersByTime( 180000 );
			expect( getCalls.length ).toBeGreaterThan( 0 );
		} );

		it( 'stops polling once the first load succeeds after live updates connected', () => {
			client.getNotes();
			// Live updates connect while the first load is in flight.
			pinghubCallback( null, { response: { type: 'open' } } );
			// An empty inbox, so a stray timer would fetch the list again.
			getCalls[ 0 ].callback( null, { notes: [], last_seen_time: 0 } );
			getCalls.length = 0;

			vi.advanceTimersByTime( 180000 );

			expect( getCalls ).toHaveLength( 0 );
		} );
	} );

	describe( 'live follow pushes', () => {
		const seedFollowNote = () => {
			client.getNotes();
			getCalls[ 0 ].callback( null, {
				notes: [ makeFollowNote( 99001, 9001 ) ],
				last_seen_time: 0,
			} );
			getCalls.length = 0;
			pinghubCallback( null, { response: { type: 'open' } } );
		};

		const receiveMessage = ( message ) =>
			pinghubCallback( null, {
				response: { type: 'message', data: JSON.stringify( message ) },
			} );

		const receiveMessagesTogether = ( ...messages ) => {
			const main = client.main;
			client.main = vi.fn();
			messages.forEach( receiveMessage );
			client.main = main;
		};

		const receivePush = ( noteId ) => receiveMessage( { action: 'push', note_id: noteId } );

		it( 'emits only the target site candidate after hydrating a single live follow push', () => {
			seedFollowNote();
			const subscriberActionListener = listenForRenderNotes();
			const receivedAt = Date.now();
			receivePush( 99001 );
			vi.setSystemTime( receivedAt + 1000 );

			client.main();
			expect( getCalls ).toHaveLength( 1 );
			getCalls[ 0 ].callback( null, {
				notes: [ makeFollowNote( 99001, 9001, 800, 'hash-99001-updated' ) ],
			} );

			expect( subscriberActionListener.actions ).toHaveLength( 1 );
			expect( subscriberActionListener.actions[ 0 ].subscriberNotifications ).toEqual( [
				expect.objectContaining( {
					targetSiteId: 9001,
					type: 'follow',
					receivedAt,
				} ),
			] );
			expect(
				subscriberActionListener.actions[ 0 ].subscriberNotifications[ 0 ]
			).not.toHaveProperty( 'noteId' );
			subscriberActionListener.stop();
		} );

		it( 'emits candidates for hydrated follow notes in a coalesced push batch', () => {
			seedFollowNote();
			const subscriberActionListener = listenForRenderNotes();
			receiveMessagesTogether(
				{ action: 'push', note_id: 99001 },
				{ action: 'push', note_id: 99002 }
			);

			client.main();
			expect( getCalls ).toHaveLength( 1 );
			getCalls[ 0 ].callback( null, {
				notes: [
					makeFollowNote( 99001, 9001, 700, 'hash-99001-updated' ),
					makeFollowNote( 99002, 9002 ),
				],
				last_seen_time: 0,
			} );

			expect( subscriberActionListener.actions[ 0 ].subscriberNotifications ).toEqual( [
				expect.objectContaining( { targetSiteId: 9001, type: 'follow' } ),
				expect.objectContaining( { targetSiteId: 9002, type: 'follow' } ),
			] );
			subscriberActionListener.stop();
		} );

		it.each( [
			[ 'non-follow note', { ...makeNote( 99001 ), meta: { ids: { site: 9001 } } } ],
			[ 'missing target site', { ...makeFollowNote( 99001, undefined ) } ],
			[ 'non-numeric target site', { ...makeFollowNote( 99001, '9001' ) } ],
		] )( 'does not emit a candidate for a %s', ( _description, note ) => {
			seedFollowNote();
			const subscriberActionListener = listenForRenderNotes();
			receivePush( 99001 );

			client.main();
			getCalls[ 0 ].callback( null, { notes: [ note ] } );

			expect( subscriberActionListener.actions[ 0 ] ).not.toHaveProperty(
				'subscriberNotifications'
			);
			subscriberActionListener.stop();
		} );

		it( 'coalesces repeated note IDs to the earliest receipt in one push batch', () => {
			seedFollowNote();
			const subscriberActionListener = listenForRenderNotes();
			const firstReceivedAt = Date.now();
			const main = client.main;
			client.main = vi.fn();
			receivePush( 99001 );
			vi.setSystemTime( firstReceivedAt + 1000 );
			receivePush( 99001 );
			client.main = main;

			client.main();
			getCalls[ 0 ].callback( null, {
				notes: [ makeFollowNote( 99001, 9001, 700, 'hash-99001-updated' ) ],
			} );

			expect( subscriberActionListener.actions[ 0 ].subscriberNotifications ).toHaveLength( 1 );
			expect( subscriberActionListener.actions[ 0 ].subscriberNotifications[ 0 ].receivedAt ).toBe(
				firstReceivedAt
			);
			subscriberActionListener.stop();
		} );

		it( 'does not infer candidates from unrelated messages or unhydrated push IDs', () => {
			seedFollowNote();
			const subscriberActionListener = listenForRenderNotes();
			receivePush( 99002 );
			receiveMessage( { action: 'poll', note_id: 99001 } );

			client.main();
			getCalls[ 0 ].callback( null, { notes: [ makeFollowNote( 99001, 9001 ) ] } );

			expect( subscriberActionListener.actions[ 0 ] ).not.toHaveProperty(
				'subscriberNotifications'
			);
			subscriberActionListener.stop();
		} );

		it( 'preserves push receipt time when hydration responses arrive out of order', () => {
			seedFollowNote();
			const subscriberActionListener = listenForRenderNotes();
			const firstReceivedAt = Date.now();
			receivePush( 99001 );
			client.main();
			vi.setSystemTime( firstReceivedAt + 1000 );
			const secondReceivedAt = Date.now();
			receivePush( 99001 );
			client.main();

			getCalls[ 1 ].callback( null, {
				notes: [ makeFollowNote( 99001, 9001, 700, 'hash-99001-updated-2' ) ],
			} );
			getCalls[ 0 ].callback( null, {
				notes: [ makeFollowNote( 99001, 9001, 700, 'hash-99001-updated-1' ) ],
			} );

			expect( subscriberActionListener.actions ).toHaveLength( 2 );
			expect( subscriberActionListener.actions[ 0 ].subscriberNotifications[ 0 ].receivedAt ).toBe(
				secondReceivedAt
			);
			expect( subscriberActionListener.actions[ 1 ].subscriberNotifications[ 0 ].receivedAt ).toBe(
				firstReceivedAt
			);
			subscriberActionListener.stop();
		} );

		it( 'limits mixed message hydration to IDs from live push messages', () => {
			seedFollowNote();
			const subscriberActionListener = listenForRenderNotes();
			receiveMessagesTogether(
				{ action: 'push', note_id: 99001 },
				{ action: 'poll', note_id: 99002 }
			);

			client.main();
			getCalls[ 0 ].callback( null, {
				notes: [
					makeFollowNote( 99001, 9001, 700, 'hash-99001-updated' ),
					makeFollowNote( 99002, 9002 ),
				],
				last_seen_time: 0,
			} );

			expect( subscriberActionListener.actions[ 0 ].subscriberNotifications ).toEqual( [
				expect.objectContaining( { targetSiteId: 9001, type: 'follow' } ),
			] );
			subscriberActionListener.stop();
		} );

		it( 'does not emit a candidate when a pushed note is absent from the hydrated response', () => {
			seedFollowNote();
			const subscriberActionListener = listenForRenderNotes();
			receivePush( 99002 );

			getCalls[ 0 ].callback( null, { notes: [ makeFollowNote( 99001, 9001 ) ] } );

			expect( subscriberActionListener.actions[ 0 ] ).not.toHaveProperty(
				'subscriberNotifications'
			);
			subscriberActionListener.stop();
		} );

		it( 'preserves hidden receipt state so hydration cannot deliver an alert after becoming visible', () => {
			seedFollowNote();
			const subscriberActionListener = listenForRenderNotes();
			client.isVisible = false;
			receivePush( 99001 );
			client.isVisible = true;
			client.main();

			getCalls[ 0 ].callback( null, {
				notes: [ makeFollowNote( 99001, 9001, 700, 'hash-99001-updated' ) ],
			} );

			expect( subscriberActionListener.actions[ 0 ].subscriberNotifications ).toEqual( [
				expect.objectContaining( { targetSiteId: 9001, wasVisibleAtReceipt: false } ),
			] );
			subscriberActionListener.stop();
		} );

		it( 'does not emit candidates during the initial note bootstrap', () => {
			const subscriberActionListener = listenForRenderNotes();

			client.getNotes();
			getCalls[ 0 ].callback( null, {
				notes: [ makeFollowNote( 99001, 9001 ) ],
				last_seen_time: 0,
			} );

			expect( subscriberActionListener.actions[ 0 ] ).not.toHaveProperty(
				'subscriberNotifications'
			);
			subscriberActionListener.stop();
		} );

		it( 'suppresses a repeated note snapshot but alerts when the follow note snapshot changes', () => {
			seedFollowNote();
			const subscriberActionListener = listenForRenderNotes();

			receivePush( 99001 );
			client.main();
			getCalls[ 0 ].callback( null, { notes: [ makeFollowNote( 99001, 9001 ) ] } );
			expect( subscriberActionListener.actions[ 0 ] ).not.toHaveProperty(
				'subscriberNotifications'
			);

			getCalls.length = 0;
			receivePush( 99001 );
			client.main();
			getCalls[ 0 ].callback( null, {
				notes: [ makeFollowNote( 99001, 9001, 700, 'hash-99001-updated' ) ],
			} );

			expect( subscriberActionListener.actions[ 1 ].subscriberNotifications ).toEqual( [
				expect.objectContaining( { targetSiteId: 9001, type: 'follow' } ),
			] );
			subscriberActionListener.stop();
		} );

		it( 'does not emit candidates for polling updates to the same follow note', () => {
			seedFollowNote();
			const subscriberActionListener = listenForRenderNotes();

			client.getNotes();
			getCalls[ 0 ].callback( null, {
				notes: [ makeFollowNote( 99001, 9001, 801 ) ],
				last_seen_time: 0,
			} );

			expect( subscriberActionListener.actions[ 0 ] ).not.toHaveProperty(
				'subscriberNotifications'
			);
			subscriberActionListener.stop();
		} );
	} );

	describe( 'read status changed in another tab', () => {
		const note = { ...makeNote( 100 ), read: 1 };
		const isRead = () => getIsNoteRead( store.getState(), note );
		const receiveStorageEvent = ( newValue ) =>
			window.dispatchEvent(
				new StorageEvent( 'storage', { key: `note_read_status_${ note.id }`, newValue } )
			);

		beforeEach( () => {
			store.dispatch( actions.notes.addNotes( [ note ] ) );
		} );

		it( 'marks the note as unread when the other tab stores it as unread', () => {
			receiveStorageEvent( '0' );

			expect( isRead() ).toBe( false );
		} );

		it( 'marks the note as read when the other tab stores it as read', () => {
			receiveStorageEvent( '0' );
			receiveStorageEvent( '1' );

			expect( isRead() ).toBe( true );
		} );

		it( 'keeps the note unread when the other tab clears its stored status', () => {
			receiveStorageEvent( '0' );
			receiveStorageEvent( null );

			expect( isRead() ).toBe( false );
		} );
	} );

	describe( 'fetching one note', () => {
		const answerNote = ( ...args ) =>
			getCalls.find( ( call ) => call.path.path === '/notifications/100' ).callback( ...args );

		beforeEach( () => {
			seedFirstWindow();
		} );

		it( 'says the note was found when the server returns it', async () => {
			const found = client.getNote( 100 );
			answerNote( null, { notes: [ makeNote( 100 ) ] } );

			await expect( found ).resolves.toBe( true );
		} );

		it( 'says the note was not found when the server no longer has it', async () => {
			const found = client.getNote( 100 );
			answerNote( null, { notes: [] } );

			await expect( found ).resolves.toBe( false );
		} );

		it( 'says the note was not found when the server refuses it', async () => {
			const found = client.getNote( 100 );
			answerNote( { status: 404, error: 'not_found' } );

			await expect( found ).resolves.toBe( false );
		} );

		it( 'does not say either way when the request fails for another reason', async () => {
			const serverError = client.getNote( 100 );
			answerNote( { status: 502 } );
			getCalls.length = 0;
			const networkError = client.getNote( 100 );
			answerNote( new Error( 'offline' ) );

			await expect( serverError ).resolves.toBeUndefined();
			await expect( networkError ).resolves.toBeUndefined();
		} );
	} );

	describe( 'opening the panel while live updates are connected', () => {
		const listCalls = () => getCalls.filter( ( call ) => call.path.path === '/notifications/' );
		const setPanelOpen = ( isShowing ) => client.setVisibility( { isShowing, isVisible: true } );

		beforeEach( () => {
			seedFirstWindow();
			pinghubCallback( null, { response: { type: 'open' } } );
		} );

		it( 'checks note IDs and hashes and skips a quick reopen after success', () => {
			setPanelOpen( true );
			expect( listCalls() ).toHaveLength( 1 );
			const [ firstCheck ] = listCalls();
			expect( firstCheck.query ).toHaveProperty( 'fields', 'id,note_hash' );
			expect( firstCheck.query ).not.toHaveProperty( 'before' );
			firstCheck.callback( null, {
				notes: fullPage( 10, 100 ).map( ( { id, note_hash } ) => ( { id, note_hash } ) ),
				last_seen_time: 0,
			} );

			setPanelOpen( false );
			vi.advanceTimersByTime( 1000 );
			setPanelOpen( true );
			expect( listCalls() ).toHaveLength( 1 );

			setPanelOpen( false );
			vi.advanceTimersByTime( 1000 );
			setPanelOpen( true );
			expect( listCalls() ).toHaveLength( 2 );
		} );

		it( 'retries on a quick reopen when the list check failed', () => {
			setPanelOpen( true );
			listCalls()[ 0 ].callback( { status: 500, error: 'server_error' } );

			setPanelOpen( false );
			setPanelOpen( true );
			expect( listCalls() ).toHaveLength( 2 );
		} );

		it( 'checks the head after an older page finishes loading', async () => {
			client.loadMore();
			setPanelOpen( true );

			expect( listCalls() ).toHaveLength( 1 );
			const [ olderPage ] = listCalls();
			expect( olderPage.query ).toHaveProperty( 'before' );
			olderPage.callback( null, { notes: fullPage( 10, 91 ), last_seen_time: 0 } );
			await Promise.resolve();

			expect( listCalls() ).toHaveLength( 2 );
			expect( listCalls()[ 1 ].query ).toHaveProperty( 'fields', 'id,note_hash' );
		} );

		it( 'loads an older page after an unchanged head check', async () => {
			setPanelOpen( true );
			client.loadMore();

			expect( listCalls() ).toHaveLength( 1 );
			listCalls()[ 0 ].callback( null, {
				notes: fullPage( 10, 100 ).map( ( { id, note_hash } ) => ( { id, note_hash } ) ),
				last_seen_time: 0,
			} );
			await Promise.resolve();

			expect( listCalls() ).toHaveLength( 2 );
			expect( listCalls()[ 1 ].query ).toHaveProperty( 'before' );
		} );
	} );

	describe( 'notes whose push was lost while live updates were disconnected', () => {
		const LAST_SEEN_TIME = Date.UTC( 2026, 4, 1 ) / 1000;
		const listCalls = () => getCalls.filter( ( call ) => call.path.path === '/notifications/' );
		const noteCalls = ( id ) =>
			getCalls.filter( ( call ) => call.path.path === `/notifications/${ id }` );
		const isListCheck = ( call ) => call.query.fields === 'id,note_hash';
		const listCheckAnswer = ( startId = 100 ) => ( {
			notes: fullPage( 10, startId ).map( ( { id, note_hash } ) => ( { id, note_hash } ) ),
			last_seen_time: LAST_SEEN_TIME,
		} );
		const headAnswer = ( startId ) => ( {
			notes: fullPage( 10, startId ),
			last_seen_time: LAST_SEEN_TIME,
		} );
		const storedIds = () => getAllNotes( store.getState() ).map( ( note ) => note.id );
		const setVisible = ( isVisible, isShowing = false ) =>
			client.setVisibility( { isShowing, isVisible } );
		const drop = () => pinghubCallback( null, { response: { type: 'close' } } );
		// The client subscribes again after refresh_ms, and a visible tab polls then too.
		const resubscribe = () => {
			const previousCallback = pinghubCallback;
			vi.advanceTimersByTime( 30000 );
			expect( pinghubCallback ).not.toBe( previousCallback );
		};
		const open = () => pinghubCallback( null, { response: { type: 'open' } } );
		const reconnect = () => {
			resubscribe();
			open();
		};
		const push = ( noteId ) =>
			pinghubCallback( null, {
				response: { type: 'message', data: JSON.stringify( { action: 'push', note_id: noteId } ) },
			} );
		// `sent` is every request the test expects so far, so one sent by the last answer fails too.
		const expectNoMoreRequests = ( sent ) => {
			expect( getCalls ).toHaveLength( sent );
			vi.advanceTimersByTime( 180000 );
			expect( getCalls ).toHaveLength( sent );
		};

		beforeEach( () => {
			client.getNotes();
			getCalls[ 0 ].callback( null, headAnswer( 100 ) );
			open();
			getCalls.length = 0;
		} );

		it( 'sends nothing while a connection that never dropped stays open', () => {
			setVisible( false );
			setVisible( true );
			vi.advanceTimersByTime( 180000 );

			expect( getCalls ).toHaveLength( 0 );
		} );

		it( 'checks the list when a background tab that reconnected is shown again', () => {
			setVisible( false );
			drop();
			reconnect();
			vi.advanceTimersByTime( 180000 );
			expect( getCalls ).toHaveLength( 0 );

			setVisible( true );
			expect( listCalls() ).toHaveLength( 1 );
			expect( isListCheck( listCalls()[ 0 ] ) ).toBe( true );

			listCalls()[ 0 ].callback( null, listCheckAnswer() );
			expectNoMoreRequests( 1 );
		} );

		it( 'checks the list as soon as a visible tab reconnects', () => {
			drop();
			resubscribe();
			expect( listCalls() ).toHaveLength( 1 );
			listCalls()[ 0 ].callback( null, listCheckAnswer() );

			open();
			expect( listCalls() ).toHaveLength( 2 );
			expect( isListCheck( listCalls()[ 1 ] ) ).toBe( true );
			listCalls()[ 1 ].callback( null, listCheckAnswer() );
			expectNoMoreRequests( 2 );
		} );

		it( 'checks again after a poll sent before the reconnect, which can miss notes', () => {
			drop();
			reconnect();
			expect( listCalls() ).toHaveLength( 1 );
			listCalls()[ 0 ].callback( null, listCheckAnswer() );
			expect( listCalls() ).toHaveLength( 1 );

			vi.advanceTimersByTime( 30000 );
			expect( listCalls() ).toHaveLength( 2 );
			expect( isListCheck( listCalls()[ 1 ] ) ).toBe( true );
			listCalls()[ 1 ].callback( null, listCheckAnswer() );
			expectNoMoreRequests( 2 );
		} );

		it( 'does not count a check sent before the connection dropped', () => {
			setVisible( true, true );
			const [ checkFromBeforeTheDrop ] = listCalls();
			drop();
			reconnect();
			checkFromBeforeTheDrop.callback( null, listCheckAnswer() );
			expect( listCalls() ).toHaveLength( 1 );

			vi.advanceTimersByTime( 30000 );
			expect( listCalls() ).toHaveLength( 2 );
			expect( isListCheck( listCalls()[ 1 ] ) ).toBe( true );
			listCalls()[ 1 ].callback( null, listCheckAnswer() );
			expectNoMoreRequests( 2 );
		} );

		it( 'loads the notes the check finds, and retries after the backoff when that fails', () => {
			setVisible( false );
			drop();
			reconnect();
			setVisible( true );
			listCalls()[ 0 ].callback( null, listCheckAnswer( 101 ) );
			expect( listCalls() ).toHaveLength( 2 );
			expect( isListCheck( listCalls()[ 1 ] ) ).toBe( false );

			listCalls()[ 1 ].callback( { status: 504 } );
			vi.advanceTimersByTime( 59999 );
			expect( getCalls ).toHaveLength( 2 );
			vi.advanceTimersByTime( 1 );
			expect( listCalls() ).toHaveLength( 3 );

			listCalls()[ 2 ].callback( null, listCheckAnswer( 101 ) );
			listCalls()[ 3 ].callback( null, headAnswer( 101 ) );
			expect( storedIds() ).toContain( 101 );
			expectNoMoreRequests( 4 );
		} );

		it( 'waits for the retry instead of checking again when the panel closes', () => {
			setVisible( false );
			drop();
			reconnect();
			setVisible( true, true );
			expect( listCalls() ).toHaveLength( 1 );
			listCalls()[ 0 ].callback( { status: 504 } );

			setVisible( true, false );
			expect( getCalls ).toHaveLength( 1 );
			vi.advanceTimersByTime( 60000 );
			expect( listCalls() ).toHaveLength( 2 );
		} );

		it( 'fetches a note pushed before the check, and checks the list too', () => {
			setVisible( false );
			drop();
			reconnect();
			push( 102 );

			setVisible( true );
			expect( noteCalls( 102 ) ).toHaveLength( 1 );
			expect( listCalls() ).toHaveLength( 1 );
			expect( isListCheck( listCalls()[ 0 ] ) ).toBe( true );

			listCalls()[ 0 ].callback( null, listCheckAnswer( 102 ) );
			listCalls()[ 1 ].callback( null, headAnswer( 102 ) );
			noteCalls( 102 )[ 0 ].callback( null, { notes: [ makeNote( 102 ) ] } );
			expect( storedIds() ).toEqual( expect.arrayContaining( [ 101, 102 ] ) );
			expectNoMoreRequests( 3 );
		} );

		it( 'fetches a note pushed while the check is on its way', () => {
			setVisible( false );
			drop();
			reconnect();
			setVisible( true );
			expect( listCalls() ).toHaveLength( 1 );

			push( 101 );
			expect( noteCalls( 101 ) ).toHaveLength( 1 );
			expect( listCalls() ).toHaveLength( 1 );

			listCalls()[ 0 ].callback( null, listCheckAnswer() );
			noteCalls( 101 )[ 0 ].callback( null, { notes: [ makeNote( 101 ) ] } );
			expect( storedIds() ).toContain( 101 );
			expectNoMoreRequests( 2 );
		} );

		it( 'checks once after the connection reports an error and then closes', () => {
			setVisible( false );
			pinghubCallback( null, { response: { type: 'error' } } );
			drop();
			reconnect();

			setVisible( true );
			expect( listCalls() ).toHaveLength( 1 );
			listCalls()[ 0 ].callback( null, listCheckAnswer() );
			expectNoMoreRequests( 1 );
		} );

		it( 'checks as a panel check when the panel opens, so loading older notes waits for it', async () => {
			setVisible( false );
			drop();
			reconnect();

			setVisible( true, true );
			client.loadMore();
			expect( listCalls() ).toHaveLength( 1 );
			expect( isListCheck( listCalls()[ 0 ] ) ).toBe( true );

			listCalls()[ 0 ].callback( null, listCheckAnswer() );
			await Promise.resolve();
			expect( listCalls() ).toHaveLength( 2 );
			expect( listCalls()[ 1 ].query ).toHaveProperty( 'before' );
		} );
	} );

	describe( 'notes marked as unread here, when the panel opens', () => {
		const NOTE_ID = 100;
		const noteCalls = () =>
			getCalls.filter( ( call ) => call.path.path === `/notifications/${ NOTE_ID }` );
		const isRead = () =>
			getIsNoteRead(
				store.getState(),
				getAllNotes( store.getState() ).find( ( note ) => note.id === NOTE_ID )
			);
		const openPanel = () => client.setVisibility( { isShowing: true, isVisible: true } );

		beforeEach( () => {
			seedFirstWindow();
			// A live connection: nothing is fetched unless the client asks.
			client.subscribed = true;
		} );

		it( 'asks the server for them again', () => {
			store.dispatch( actions.notes.unreadNote( NOTE_ID ) );

			openPanel();

			expect( noteCalls() ).toHaveLength( 1 );
		} );

		it( 'shows what the server has once the hold is over', () => {
			store.dispatch( actions.notes.unreadNote( NOTE_ID ) );
			expect( isRead() ).toBe( false );
			vi.advanceTimersByTime( 10001 );

			openPanel();
			noteCalls()[ 0 ].callback( null, { notes: [ { ...makeNote( NOTE_ID ), read: 1 } ] } );

			expect( isRead() ).toBe( true );

			// The override is gone, so the next time the panel opens nothing is asked.
			client.setVisibility( { isShowing: false, isVisible: true } );
			getCalls.length = 0;
			openPanel();
			expect( noteCalls() ).toHaveLength( 0 );
		} );

		it( 'keeps the note unread when the answer was asked for before the hold was over', () => {
			store.dispatch( actions.notes.unreadNote( NOTE_ID ) );

			openPanel();
			vi.advanceTimersByTime( 10001 );
			noteCalls()[ 0 ].callback( null, { notes: [ { ...makeNote( NOTE_ID ), read: 1 } ] } );

			expect( isRead() ).toBe( false );
		} );

		it( 'asks for nothing once the note is no longer in the list', () => {
			store.dispatch( actions.notes.unreadNote( NOTE_ID ) );
			store.dispatch( actions.notes.removeNotes( [ NOTE_ID ] ) );

			openPanel();

			expect( noteCalls() ).toHaveLength( 0 );
		} );

		it( 'stops asking for a note the server no longer has', () => {
			store.dispatch( actions.notes.unreadNote( NOTE_ID ) );

			openPanel();
			noteCalls()[ 0 ].callback( null, { notes: [] } );

			client.setVisibility( { isShowing: false, isVisible: true } );
			getCalls.length = 0;
			openPanel();
			expect( noteCalls() ).toHaveLength( 0 );
		} );

		it( 'asks again after a request that failed', () => {
			store.dispatch( actions.notes.unreadNote( NOTE_ID ) );

			openPanel();
			noteCalls()[ 0 ].callback( { status: 500 } );

			client.setVisibility( { isShowing: false, isVisible: true } );
			getCalls.length = 0;
			openPanel();
			expect( noteCalls() ).toHaveLength( 1 );
		} );

		it( 'asks for nothing when no note is marked as unread here', () => {
			store.dispatch( actions.notes.readNote( NOTE_ID ) );

			openPanel();

			expect( noteCalls() ).toHaveLength( 0 );
		} );

		it( 'asks for nothing while the page is hidden', () => {
			store.dispatch( actions.notes.unreadNote( NOTE_ID ) );
			client.isVisible = false;

			client.setVisibility( { isShowing: true, isVisible: false } );

			expect( noteCalls() ).toHaveLength( 0 );
		} );
	} );
} );
