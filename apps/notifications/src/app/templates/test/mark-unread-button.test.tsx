/**
 * @vitest-environment jsdom
 */
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import getIsNoteRead from '../../../panel/state/selectors/get-is-note-read';
import { renderWithInbox } from '../../../testing-library';
import { AppProvider } from '../../context';
import { getInbox } from '../../inbox-cache';
import NotificationApp from '../../index';
import { init as initWpcom } from '../../requests';
import MarkUnreadButton from '../mark-unread-button';
import type { Note } from '../../types';

vi.mock( '../../../panel/helpers/log-error', () => ( { reportRequestError: vi.fn() } ) );

const note = { id: 5, type: 'comment', read: 1 } as Note;

describe( 'MarkUnreadButton', () => {
	let post: ReturnType< typeof vi.fn >;

	beforeEach( () => {
		localStorage.clear();
		post = vi.fn().mockResolvedValue( { success: true } );
		initWpcom( { req: { post } } );
	} );

	it( 'renders nothing while the feature is off', () => {
		renderWithInbox(
			<AppProvider client={ null } locale="en">
				<MarkUnreadButton note={ note } goBack={ vi.fn() } />
			</AppProvider>
		);

		expect( screen.queryByRole( 'button', { name: 'Mark as unread' } ) ).not.toBeInTheDocument();
	} );

	it( 'marks the note as unread and closes it', async () => {
		const goBack = vi.fn();
		renderWithInbox(
			<AppProvider client={ null } locale="en" features={ { markAsUnread: true } }>
				<MarkUnreadButton note={ note } goBack={ goBack } />
			</AppProvider>
		);

		await userEvent.click( screen.getByRole( 'button', { name: 'Mark as unread' } ) );

		expect( post ).toHaveBeenCalledWith( { path: '/notifications/read' }, null, {
			counts: { 5: -1 },
		} );
		expect( goBack ).toHaveBeenCalledTimes( 1 );
	} );

	it( 'restores the read status after the unread request fails and the note closes', async () => {
		const isRead = () => getIsNoteRead( getInbox(), note );
		const goBack = vi.fn();
		let fail!: ( error: Error ) => void;
		post.mockReturnValueOnce(
			new Promise( ( resolve, reject ) => {
				fail = reject;
			} )
		);
		const panel = renderWithInbox(
			<AppProvider client={ null } locale="en" features={ { markAsUnread: true } }>
				<MarkUnreadButton note={ note } goBack={ goBack } />
			</AppProvider>
		);
		await userEvent.click( screen.getByRole( 'button', { name: 'Mark as unread' } ) );
		expect( goBack ).toHaveBeenCalledTimes( 1 );
		expect( isRead() ).toBe( false );
		panel.unmount();
		fail( new Error( 'Offline' ) );
		await waitFor( () => expect( isRead() ).toBe( true ) );
		expect( localStorage.getItem( 'note_read_status_5' ) ).toBe( '1' );
	} );

	it( 'queues mark as unread behind a pushed note’s read request across a panel reopen', async () => {
		Element.prototype.scrollIntoView = vi.fn();
		const makeNote = ( id: number ) => ( {
			...note,
			id,
			read: 0,
			noticon: '',
			note_hash: 'hash-' + id,
			timestamp: new Date( Date.UTC( 2026, 5, id ) ).toISOString(),
			title: 'Comment ' + id,
			subject: [ { text: 'Message ' + id, ranges: [], media: [] } ],
			body: [],
		} );
		const notes = [ makeNote( 2 ), makeNote( 1 ) ];
		const connect = vi.fn();
		const writes: { counts: Record< string, number >; finish: () => void }[] = [];
		const wpcom = {
			pinghub: { connect },
			req: {
				get: async ( { path }: { path: string } ) => {
					const id = Number( path.split( '/' ).pop() );
					return {
						notes: id ? notes.filter( ( item ) => item.id === id ) : notes,
						last_seen_time: 1,
					};
				},
				post: vi.fn( ( { path }, query, body ) => {
					if ( path !== '/notifications/read' ) {
						return Promise.resolve( { success: true } );
					}
					const { counts } = body;
					return new Promise( ( resolve ) =>
						writes.push( {
							counts,
							finish: () => resolve( { success: true, updated: Object.keys( counts ) } ),
						} )
					);
				} ),
			},
		};
		const user = userEvent.setup();
		const renderPanel = () =>
			render( <NotificationApp wpcom={ wpcom } features={ { markAsUnread: true } } /> );
		const panel = renderPanel();
		await screen.findByRole( 'button', { name: 'Message 2' } );
		notes.unshift( makeNote( 3 ) );
		const receive = connect.mock.calls[ 0 ][ 1 ];
		await act( async () =>
			receive( null, {
				response: { type: 'message', data: JSON.stringify( { action: 'push', note_id: 3 } ) },
			} )
		);
		await user.click( await screen.findByRole( 'button', { name: 'Message 3' } ) );
		await user.click( await screen.findByRole( 'button', { name: 'Mark as unread' } ) );
		expect( writes.map( ( write ) => write.counts ) ).toEqual( [ { 3: 9999 } ] );
		panel.unmount();
		renderPanel();
		await act( async () => writes[ 0 ].finish() );
		await waitFor( () =>
			expect( writes.map( ( write ) => write.counts ) ).toEqual( [ { 3: 9999 }, { 3: -1 } ] )
		);
		await act( async () => writes[ 1 ].finish() );
		await user.click( screen.getByRole( 'tab', { name: 'Unread' } ) );
		expect( await screen.findAllByRole( 'button', { name: 'Message 3' } ) ).toHaveLength( 1 );
		expect( screen.getByRole( 'button', { name: 'Message 1' } ) ).toBeVisible();
	} );
} );
