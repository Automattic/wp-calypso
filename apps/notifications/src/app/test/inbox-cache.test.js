import { vi } from 'vitest';
import getIsNoteRead from '../../panel/state/selectors/get-is-note-read';
import { listen } from '../events';
import { approveNote, getInbox, inboxData, likeNote, openNote } from '../inbox-cache';
import { init, markReadStatus } from '../requests';

const note = { id: 5, read: 1 };
const isRead = () => getIsNoteRead( getInbox(), note );

describe( 'live inbox', () => {
	beforeEach( () => {
		vi.useFakeTimers();
		localStorage.clear();
		init( { req: { post: async () => ( { success: true } ) } } );
		inboxData.addNotes( [ note ] );
	} );
	afterEach( () => {
		vi.useRealTimers();
		localStorage.clear();
	} );

	it( 'ignores stale pages and accepts a fresh read status after the unread write settles', async () => {
		inboxData.unreadNote( note.id );
		const pending = markReadStatus( note.id, false );
		const before = Date.now();
		vi.advanceTimersByTime( 10001 );
		inboxData.addNotes( [ note ] );
		expect( isRead() ).toBe( false );

		await pending;
		inboxData.addNotes( [ note ], before );
		expect( isRead() ).toBe( false );
		inboxData.addNotes( [ note ] );
		expect( isRead() ).toBe( true );
	} );

	it( 'keeps an opened note read when an older page arrives', async () => {
		const post = vi.fn().mockResolvedValue( { success: true } );
		init( { req: { post } } );
		const unread = { ...note, read: 0 };
		inboxData.addNotes( [ unread ] );
		openNote( note.id );
		openNote( note.id );
		inboxData.addNotes( [ unread ] );
		await vi.advanceTimersByTimeAsync( 0 );
		expect( post ).toHaveBeenCalledTimes( 1 );
		expect( getIsNoteRead( getInbox(), unread ) ).toBe( true );
	} );

	it( 'notifies the host when approval changes until it unsubscribes', () => {
		const refreshMenu = vi.fn();
		const unsubscribe = listen( { APPROVE_NOTE: [ refreshMenu ] } );
		approveNote( note.id, true );
		unsubscribe();
		approveNote( note.id, false );
		expect( refreshMenu ).toHaveBeenCalledExactlyOnceWith( undefined, {
			type: 'APPROVE_NOTE',
			noteId: note.id,
			isApproved: true,
		} );
	} );

	it( 'expires optimistic approvals and likes independently after the last toggle', () => {
		approveNote( note.id, true );
		likeNote( note.id, true );
		vi.advanceTimersByTime( 5000 );
		approveNote( note.id, false );
		inboxData.addNotes( [ note ] );
		vi.advanceTimersByTime( 5000 );
		expect( getInbox().notes.noteApprovals[ note.id ] ).toBe( false );
		expect( getInbox().notes.noteLikes ).toEqual( {} );
		vi.advanceTimersByTime( 5000 );
		expect( getInbox().notes.noteApprovals ).toEqual( {} );
	} );
} );
