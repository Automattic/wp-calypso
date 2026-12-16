/**
 * @vitest-environment jsdom
 */
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import { resetInbox } from '../../../testing-library/reset-inbox';
import { AppProvider } from '../../context';
import { inboxData } from '../../inbox-cache';
import NotificationApp from '../../index';
import NoteList from '../index';
import type { FilterName } from '../../types';

vi.mock( '../../../panel/helpers/log-error', () => ( { reportRequestError: vi.fn() } ) );

const ERROR_MESSAGE = 'Notifications unavailable';

const noop = () => {};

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

const renderTab = ( filterName: FilterName = 'all' ) => {
	const client = {
		hasMoreNotes: () => false,
		loadMore: noop,
		setFilter: noop,
		retryLoad: vi.fn(),
	};
	const view = render(
		<AppProvider client={ client as never } locale="en">
			<NoteList filterName={ filterName } selectedNoteId={ undefined } setSelectedNoteId={ noop } />
		</AppProvider>
	);
	return { ...view, client };
};

describe( 'NoteList when the first load fails', () => {
	beforeAll( () => {
		Element.prototype.scrollIntoView = noop;
	} );

	it( 'retries the failed first request and displays the returned notes', async () => {
		const user = userEvent.setup();
		const page = { notes: [ makeNote( 1, 'A comment' ) ], last_seen_time: 1 };
		resetInbox();
		const get = vi.fn().mockRejectedValueOnce( { status: 503 } ).mockResolvedValue( page );

		const wpcom = {
			req: { get, post: vi.fn().mockResolvedValue( { success: true } ) },
			pinghub: { connect: noop },
		};
		render( <NotificationApp wpcom={ wpcom } /> );
		await user.click( await screen.findByRole( 'button', { name: 'Try again' } ) );
		expect( await screen.findByRole( 'button', { name: 'A comment' } ) ).toBeVisible();
		expect( screen.queryByRole( 'button', { name: 'Try again' } ) ).not.toBeInTheDocument();
	} );

	it( 'loads the new host while the previous host still has a pending first page', async () => {
		resetInbox();
		const connect = vi.fn();
		let finish!: ( data: unknown ) => void;
		const get = vi.fn(
			() =>
				new Promise( ( resolve ) => {
					finish = resolve;
				} )
		);
		const first = { pinghub: { connect }, req: { get, post: vi.fn().mockResolvedValue( {} ) } };
		const second = {
			pinghub: { connect: noop },
			req: {
				get: vi
					.fn()
					.mockResolvedValue( { notes: [ makeNote( 2, 'New host' ) ], last_seen_time: 1 } ),
				post: vi.fn().mockResolvedValue( {} ),
			},
		};
		const panel = render( <NotificationApp wpcom={ first } /> );
		await waitFor( () => expect( get ).toHaveBeenCalled() );
		panel.rerender( <NotificationApp wpcom={ second } /> );
		await screen.findByRole( 'button', { name: 'New host' } );
		const receive = connect.mock.calls[ 0 ][ 1 ];
		await act( async () => {
			receive( null, {
				response: { type: 'message', data: JSON.stringify( { action: 'push', note_id: 4 } ) },
			} );
			finish( { notes: [ makeNote( 3, 'Previous host' ) ], last_seen_time: 1 } );
		} );
		expect( screen.queryByRole( 'button', { name: 'Previous host' } ) ).not.toBeInTheDocument();
		expect( screen.getByRole( 'button', { name: 'New host' } ) ).toBeVisible();
		expect( second.req.get ).toHaveBeenCalledTimes( 1 );
	} );

	it( 'replaces the spinner with an error and announces it', async () => {
		resetInbox();
		const { container } = renderTab();
		expect( container.querySelector( '.components-spinner' ) ).toBeTruthy();

		act( () => {
			inboxData.loadNotesFailed();
		} );

		expect( await screen.findByText( ERROR_MESSAGE ) ).toBeVisible();
		expect( screen.getByRole( 'button', { name: 'Try again' } ) ).toBeVisible();
		expect( container.querySelector( '.components-spinner' ) ).toBeNull();
		await waitFor( () =>
			expect( screen.getByRole( 'status' ) ).toHaveTextContent( ERROR_MESSAGE )
		);
	} );

	it( 'tries again once per click', async () => {
		const user = userEvent.setup();
		resetInbox();
		inboxData.loadNotesFailed();
		const { client } = renderTab();

		await user.click( screen.getByRole( 'button', { name: 'Try again' } ) );

		expect( client.retryLoad ).toHaveBeenCalledTimes( 1 );
		expect( client.retryLoad ).toHaveBeenCalledWith( 'all' );
	} );

	it( 'announces an error that was already there when the list opened', async () => {
		resetInbox();
		inboxData.loadNotesFailed();

		renderTab();

		await waitFor( () =>
			expect( screen.getByRole( 'status' ) ).toHaveTextContent( ERROR_MESSAGE )
		);
	} );

	it( 'moves focus to the first note when a retry brings the notes', async () => {
		const user = userEvent.setup();
		resetInbox();
		inboxData.loadNotesFailed();
		const { container } = renderTab();

		await user.click( await screen.findByRole( 'button', { name: 'Try again' } ) );
		act( () => {
			inboxData.addNotes( [ makeNote( 801, 'A comment' ) ] );
			inboxData.loadedNotes();
		} );

		await waitFor( () =>
			expect( container.querySelector( '.dataviews-view-list__item' ) ).toHaveFocus()
		);
	} );

	it( 'keeps the error up, with the button busy, while a retry is in flight', async () => {
		resetInbox();
		inboxData.loadNotesFailed();
		renderTab();

		act( () => {
			inboxData.loadNotes();
		} );

		expect( screen.getByText( ERROR_MESSAGE ) ).toBeVisible();
		await waitFor( () =>
			expect( screen.getByRole( 'button', { name: 'Try again' } ) ).toHaveAttribute(
				'aria-disabled',
				'true'
			)
		);
	} );

	it( 'shows the notes once a load succeeds', async () => {
		resetInbox();
		inboxData.loadNotesFailed();
		renderTab();

		act( () => {
			inboxData.addNotes( [ makeNote( 801, 'A comment' ) ] );
			inboxData.loadedNotes();
		} );

		expect( await screen.findByText( 'A comment' ) ).toBeVisible();
		expect( screen.queryByText( ERROR_MESSAGE ) ).not.toBeInTheDocument();
	} );

	it( 'shows the error over notes that another tab loaded', () => {
		resetInbox();
		inboxData.loadNotesFailed();
		inboxData.addNotes( [ makeNote( 801, 'A comment' ) ] );
		inboxData.setFilteredNoteIds( 'comments', [ 801 ] );
		inboxData.loadedNotes( { filter: 'comments' } );

		renderTab();

		expect( screen.getByText( ERROR_MESSAGE ) ).toBeVisible();
		expect( screen.queryByText( 'A comment' ) ).not.toBeInTheDocument();
	} );

	it( 'shows a filtered tab’s error on that tab only', () => {
		resetInbox();
		inboxData.addNotes( [ makeNote( 801, 'A comment' ) ] );
		inboxData.loadedNotes();
		inboxData.loadNotesFailed( { filter: 'unread' } );

		const allTab = renderTab();
		expect( screen.getByText( 'A comment' ) ).toBeVisible();
		expect( screen.queryByText( ERROR_MESSAGE ) ).not.toBeInTheDocument();
		allTab.unmount();

		renderTab( 'unread' as FilterName );
		expect( screen.getByText( ERROR_MESSAGE ) ).toBeVisible();
	} );
} );
