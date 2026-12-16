/**
 * @vitest-environment jsdom
 */
import { render, screen, act } from '@testing-library/react';
import { vi } from 'vitest';
import Client from '../../../panel/rest-client';
import getFilteredNoteIds from '../../../panel/state/selectors/get-filtered-note-ids';
import { resetInbox } from '../../../testing-library/reset-inbox';
import { AppProvider } from '../../context';
import { getInbox, inboxData } from '../../inbox-cache';
import { init as initWpcom } from '../../requests';
import NoteList from '../index';
import type { FilterName } from '../../types';

const noop = () => {};

// Valid, monotonic timestamps (higher id = newer note).
const makeNote = ( id: number, label: string, type = 'comment' ) => ( {
	id,
	type,
	read: 0,
	noticon: '',
	timestamp: new Date( Date.UTC( 2026, 5, 1, 0, 0, id ) ).toISOString(),
	title: `${ label } title`,
	subject: [ { text: label, ranges: [], media: [] } ],
	body: [],
} );

const page = ( ids: number[] ) => ids.map( ( id ) => makeNote( id, `note ${ id }` ) );

describe( 'NoteList load-more (integration)', () => {
	let getCalls: Array< {
		query: Record< string, unknown >;
		resolve: ( data: unknown ) => void;
	} >;
	let client: Client;

	beforeAll( () => {
		Element.prototype.scrollIntoView = noop;
	} );

	beforeEach( () => {
		vi.useFakeTimers();
		resetInbox();
		getCalls = [];
		initWpcom( {
			req: {
				get: ( _path: string, query: Record< string, unknown > ) =>
					new Promise( ( resolve ) => getCalls.push( { query, resolve } ) ),
				post: noop,
			},
			pinghub: { connect: noop },
		} as never );
		client = new Client( inboxData );
		client.isVisible = true;
		getCalls.length = 0;
	} );

	afterEach( () => {
		vi.clearAllTimers();
		vi.useRealTimers();
	} );

	const list = ( filterName: FilterName ) => (
		<AppProvider client={ client as never } locale="en">
			{ /* Key by filterName so a switch remounts the list, like the real panel. */ }
			<NoteList
				key={ filterName }
				filterName={ filterName }
				selectedNoteId={ undefined }
				setSelectedNoteId={ noop }
			/>
		</AppProvider>
	);

	const unreadCall = () => getCalls.find( ( c ) => c.query.unread );

	it( 'shows each note once when the next page includes the cursor', async () => {
		render( list( 'unread' as FilterName ) );
		const notes = page( [ 12, 11, 10, 9, 8, 7, 6, 5, 4, 3 ] );
		await act( async () => {
			getCalls[ 0 ].resolve( { notes, last_seen_time: 0 } );
			await vi.advanceTimersByTimeAsync( 0 );
		} );
		expect( getCalls[ 1 ].query.before ).toBe( Date.parse( notes[ 9 ].timestamp ) / 1000 );
		await act( async () => {
			getCalls[ 1 ].resolve( { notes: page( [ 3, 2, 1 ] ), last_seen_time: 0 } );
			await vi.advanceTimersByTimeAsync( 0 );
		} );
		expect( screen.getAllByText( 'note 3' ) ).toHaveLength( 1 );
		expect( screen.getAllByText( /^note \d+$/ ) ).toHaveLength( 12 );
		expect( getCalls ).toHaveLength( 2 );
	} );

	// The reported bug: 16 comments, first 10 shown, load more in flight, switch
	// away and back — the next 6 were fetched but dropped, so they never appeared.
	it( 'stores and shows notes whose load-more lands after switching away and back', async () => {
		const { rerender } = render( list( 'unread' as FilterName ) );

		// First page: 10 of 16 (ids 116..107, a full page ⇒ more to come).
		await act( async () => {
			unreadCall()!.resolve( {
				notes: page( [ 116, 115, 114, 113, 112, 111, 110, 109, 108, 107 ] ),
				last_seen_time: 0,
			} );
			await vi.advanceTimersByTimeAsync( 0 );
		} );
		expect( screen.getByText( 'note 116' ) ).toBeVisible();

		// The list auto-pages to fill its window: a load-more (with `before`) is now
		// in flight for the remaining notes.
		const loadMore = getCalls.find( ( c ) => c.query.unread && c.query.before );
		expect( loadMore ).toBeTruthy();

		// Switch away and back while that request is in flight.
		await act( async () => {
			rerender( list( 'comments' as FilterName ) );
		} );
		await act( async () => {
			rerender( list( 'unread' as FilterName ) );
		} );

		// The load-more response lands (the final 6: ids 106..101).
		await act( async () => {
			loadMore!.resolve( {
				notes: page( [ 106, 105, 104, 103, 102, 101 ] ),
				last_seen_time: 0,
			} );
			await vi.advanceTimersByTimeAsync( 0 );
		} );

		// All 16 are stored for the Unread tab…
		expect( getFilteredNoteIds( getInbox(), 'unread' ) ).toHaveLength( 16 );
		// …and a note from the previously-dropped page is on screen.
		expect( screen.getAllByText( 'note 101' ).length ).toBeGreaterThan( 0 );
	} );
} );
