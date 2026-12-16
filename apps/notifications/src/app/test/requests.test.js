import { setImmediate as flushRequests } from 'node:timers/promises';
import { focusManager } from '@tanstack/react-query';
import { vi } from 'vitest';
import getAllNotes from '../../panel/state/selectors/get-all-notes';
import { getInbox, inboxData } from '../inbox-cache';
import {
	fetchNote,
	init,
	isReadStatusPending,
	listNotes,
	markPostAsSeen,
	markReadStatus,
	sendLastSeenTime,
} from '../requests';

describe( 'notification queries', () => {
	it( 'retains live notes without observers and isolates a new provider from late pages', async () => {
		let resolvePage;
		const provider = {
			req: { get: () => new Promise( ( resolve ) => ( resolvePage = resolve ) ) },
		};
		init( provider );
		inboxData.addNotes( [ { id: 1 } ] );

		const callback = vi.fn();
		const page = listNotes( {}, callback );
		await flushRequests();
		init( provider );
		expect( getAllNotes( getInbox() ) ).toEqual( [ { id: 1 } ] );

		init( { req: {} } );
		resolvePage( { notes: [ { id: 2 } ] } );
		await page;
		expect( callback ).not.toHaveBeenCalled();
		expect( getAllNotes( getInbox() ) ).toEqual( [] );
	} );

	it( 'shares identical in-flight reads but fetches again on refresh', async () => {
		const data = { notes: [], last_seen_time: 123 };
		const get = vi.fn().mockResolvedValue( data );
		init( { req: { get } } );
		const callback = vi.fn();
		const first = listNotes( { unread: 1 }, callback );
		await expect( listNotes( { unread: 1 } ) ).resolves.toEqual( data );
		await first;
		expect( callback ).toHaveBeenCalledWith( null, data );
		expect( get ).toHaveBeenCalledTimes( 1 );
		await listNotes( { unread: 1 } );
		expect( get ).toHaveBeenCalledTimes( 2 );
	} );

	it( 'separates filters, pages, providers and reads across a write', async () => {
		const get = vi.fn().mockImplementation( () => new Promise( () => {} ) );
		init( { req: { get, post: async () => ( { success: true } ) } } );
		listNotes( {} );
		listNotes( { unread: 1 } );
		listNotes( { before: 1 } );
		await markReadStatus( 5, true );
		listNotes( {} );
		init( { req: { get } } );
		listNotes( {} );
		expect( get ).toHaveBeenCalledTimes( 5 );
	} );

	it( 'preserves request versions and forwards errors without retrying', async () => {
		const error = { status: 404 };
		const get = vi.fn().mockRejectedValue( error );
		init( { req: { get } } );
		const callback = vi.fn();
		await fetchNote( 5, { fields: 'id' }, callback );
		expect( callback ).toHaveBeenCalledWith( error );

		expect( get.mock.calls ).toEqual( [
			[ { path: '/notifications/5', apiVersion: '1.1' }, { fields: 'id' } ],
		] );
	} );

	it( 'sends seen updates to their respective endpoints', async () => {
		const post = vi.fn();
		init( { req: { post } } );
		await sendLastSeenTime( 123 );
		await markPostAsSeen( 2, 3 );
		expect( post.mock.calls ).toEqual( [
			[ { path: '/notifications/seen' }, null, { time: 123 } ],
			[
				{
					path: '/seen-posts/seen/blog/new',
					apiNamespace: 'wpcom/v2',
					body: { blog_id: 2, post_ids: [ 3 ], source: 'notification-web' },
				},
			],
		] );
	} );
} );

describe( 'markReadStatus', () => {
	let post;
	let provider;
	let first;

	beforeEach( () => {
		first = Promise.withResolvers();
		post = vi.fn().mockReturnValueOnce( first.promise ).mockResolvedValue( { success: true } );
		provider = { req: { post } };
		init( provider );
	} );

	it( 'keeps the same note pending and ordered across a remount', async () => {
		const order = [];
		const read = markReadStatus( 5, true, () => order.push( 'read' ) );
		const unread = markReadStatus( '5', false, () => order.push( 'unread' ) );
		init( provider );
		expect( isReadStatusPending( 5 ) ).toBe( true );
		expect( isReadStatusPending( 6 ) ).toBe( false );
		await flushRequests();
		expect( post ).toHaveBeenCalledTimes( 1 );
		first.resolve( { success: true } );
		await read;
		expect( isReadStatusPending( 5 ) ).toBe( true );
		await unread;
		expect( order ).toEqual( [ 'read', 'unread' ] );
		expect( isReadStatusPending( 5 ) ).toBe( false );
		expect( post.mock.calls ).toEqual( [
			[ { path: '/notifications/read' }, null, { counts: { 5: 9999 } } ],
			[ { path: '/notifications/read' }, null, { counts: { 5: -1 } } ],
		] );
	} );

	it( 'continues after a failure even if the callback throws', async () => {
		const error = new Error( 'offline' );
		const read = markReadStatus( 5, true, ( failure ) => {
			expect( failure ).toBe( error );
			throw new Error( 'broken callback' );
		} );
		const unread = markReadStatus( 5, false );
		first.reject( error );
		await expect( read ).rejects.toThrow( 'broken callback' );
		await unread;
		expect( post ).toHaveBeenCalledTimes( 2 );
	} );

	it( 'does not hold requests for other notes', async () => {
		const read = markReadStatus( 5, true );
		await markReadStatus( 6, true );
		expect( post ).toHaveBeenCalledTimes( 2 );
		first.resolve();
		await read;
	} );

	it( 'resumes a queued change when the tab regains focus', async () => {
		const read = markReadStatus( 5, true );
		const unread = markReadStatus( 5, false );
		await flushRequests();
		try {
			focusManager.setFocused( false );
			first.resolve();
			await read;
			expect( post ).toHaveBeenCalledTimes( 1 );
			focusManager.setFocused( true );
			await unread;
			expect( post ).toHaveBeenCalledTimes( 2 );
		} finally {
			focusManager.setFocused( undefined );
		}
	} );

	it( 'drops queued writes on a provider change', async () => {
		const callback = vi.fn();
		const read = markReadStatus( 5, true, callback );
		const unread = markReadStatus( 5, false, callback );
		await flushRequests();
		const replacement = vi.fn();
		init( { req: { post: replacement } } );
		first.resolve();
		await Promise.all( [ read, unread ] );
		expect( post ).toHaveBeenCalledTimes( 1 );
		expect( replacement ).not.toHaveBeenCalled();
		expect( callback ).not.toHaveBeenCalled();
	} );
} );
